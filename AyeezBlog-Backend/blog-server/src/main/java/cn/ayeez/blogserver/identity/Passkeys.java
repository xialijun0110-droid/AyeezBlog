package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import com.yubico.webauthn.*;
import com.yubico.webauthn.data.*;
import java.net.URI;
import java.nio.ByteBuffer;
import jakarta.servlet.http.HttpServletResponse;

@RestController
@RequestMapping("/auth/center")
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class Passkeys implements CredentialRepository {
    private final MemberStore m;
    private final JdbcTemplate db;
    private final RelyingParty rp;

    Passkeys(MemberStore m) {
        this.m=m; this.db=m.db;
        var issuer=URI.create(m.policy.issuer);
        var origins=new HashSet<>(Set.of(m.policy.issuer));
        if(m.policy.local && "localhost".equals(issuer.getHost())) origins.add("http://localhost:45174");
        rp=RelyingParty.builder().identity(RelyingPartyIdentity.builder().id(issuer.getHost()).name("XIA Blog").build())
                .credentialRepository(this).origins(origins).validateSignatureCounter(true).build();
    }
    private ByteArray handle(long id) {return new ByteArray(ByteBuffer.allocate(8).putLong(id).array());}
    @Override public Optional<ByteArray> getUserHandleForUsername(String name) {
        return Optional.ofNullable(m.sessions.find("username",name)).map(a->handle(a.id()));
    }
    @Override public Optional<String> getUsernameForUserHandle(ByteArray handle) {
        if(handle.size()!=8) return Optional.empty();
        return Optional.ofNullable(m.sessions.find("id",ByteBuffer.wrap(handle.getBytes()).getLong())).map(Sessions.Account::username);
    }
    @Override public Set<PublicKeyCredentialDescriptor> getCredentialIdsForUsername(String name) {
        return new HashSet<>(db.query("select credential from member_passkey join user on uid=id where username=?",
                (rs,n)->PublicKeyCredentialDescriptor.builder().id(new ByteArray(rs.getBytes(1))).build(),name));
    }
    @Override public Set<RegisteredCredential> lookupAll(ByteArray id) {
        return new HashSet<>(db.query("select uid,public_key,counter from member_passkey where credential=?",
            (rs,n)->RegisteredCredential.builder().credentialId(id).userHandle(handle(rs.getLong(1)))
                    .publicKeyCose(new ByteArray(rs.getBytes(2))).signatureCount(rs.getLong(3)).build(),id.getBytes()));
    }
    @Override public Optional<RegisteredCredential> lookup(ByteArray id,ByteArray handle) {
        return lookupAll(id).stream().filter(c->handle.equals(c.getUserHandle())).findFirst();
    }
    @GetMapping("/keys")
    Object list(HttpServletRequest r) {
        return db.queryForList("select label,created from member_passkey where uid=? order by created desc",m.uid(r));
    }
    @PostMapping("/keys/remove")
    Object remove(@RequestBody Map<String,String> b,HttpServletRequest r) {
        long uid=m.recent(r);
        require(db.update("delete from member_passkey where uid=? and label=?",uid,field(b,"label"))==1,404,"找不到设备");
        m.policy.audit(uid,"passkey:remove",r);
        return Map.of("ok",true);
    }

    @PostMapping("/keys/start")
    Object start(@RequestBody Map<String,String> b,HttpServletRequest r) throws Exception {
        m.policy.limit("passkey:"+r.getRemoteAddr(),30,300);
        String kind=field(b,"kind");
        Long uid=null;
        String json,options;
        if("add".equals(kind)) {
            uid=m.recent(r);
            var user=m.sessions.user(r);
            require(getCredentialIdsForUsername(user.username()).size()<10,400,"最多绑定 10 个通行密钥");
            var request=rp.startRegistration(StartRegistrationOptions.builder()
                    .user(UserIdentity.builder().name(user.username()).displayName(user.username()).id(handle(uid)).build())
                    .authenticatorSelection(AuthenticatorSelectionCriteria.builder()
                        .residentKey(ResidentKeyRequirement.REQUIRED).userVerification(UserVerificationRequirement.REQUIRED).build())
                    .timeout(120000).build());
            json=request.toJson(); options=request.toCredentialsCreateJson();
        } else {
            require("login".equals(kind),400,"未知操作");
            var request=rp.startAssertion(StartAssertionOptions.builder()
                    .userVerification(UserVerificationRequirement.REQUIRED).timeout(120000).build());
            json=request.toJson(); options=request.toCredentialsGetJson();
        }
        String token=random();
        db.update("delete from member_ceremony where expires<=? limit 100",now());
        db.update("insert into member_ceremony values(?,?,?,?,?)",m.policy.digest(token),uid,kind,json,now()+150);
        return Map.of("ticket",token,"options",options);
    }

    @PostMapping("/keys/finish")
    Object finish(@RequestBody Map<String,String> b,HttpServletRequest r,HttpServletResponse res) {
        var id=m.policy.digest(field(b,"ticket"));
        var rows=db.queryForList("select uid,kind,options_json from member_ceremony where digest=? and expires>?",id,now());
        require(rows.size()==1 && db.update("delete from member_ceremony where digest=? and expires>?",id,now())==1,
                400,"验证请求已过期，请重试");
        var row=rows.getFirst();
        String request=row.get("options_json").toString(),response=MemberStore.required(b,"credential",90000);
        if("add".equals(row.get("kind"))) {
            long uid=m.recent(r);
            require(((Number)row.get("uid")).longValue()==uid,403,"身份不匹配");
            RegistrationResult result;
            try {
                result=rp.finishRegistration(FinishRegistrationOptions.builder()
                    .request(PublicKeyCredentialCreationOptions.fromJson(request))
                    .response(PublicKeyCredential.parseRegistrationResponseJson(response)).build());
            } catch(Exception ex) {throw new IllegalArgumentException("设备注册未通过");}
            db.update("insert into member_passkey values(?,?,?,?,?,?)",result.getKeyId().getId().getBytes(),
                    uid,result.getPublicKeyCose().getBytes(),result.getSignatureCount(),MemberStore.required(b,"label",60),now());
            m.policy.audit(uid,"passkey:add",r);
            return Map.of("ok",true);
        }
        AssertionResult result;
        try {
            result=rp.finishAssertion(FinishAssertionOptions.builder().request(AssertionRequest.fromJson(request))
                    .response(PublicKeyCredential.parseAssertionResponseJson(response)).build());
        } catch(Exception ex) {throw new IllegalArgumentException("设备验证未通过");}
        require(result.isSuccess() && result.isUserVerified(),403,"设备验证未通过");
        var user=m.sessions.find("username",result.getUsername());
        require(user!=null && user.active() && (!"1".equals(b.get("admin")) || user.admin()),403,"无权登录");
        long count=result.getSignatureCount();
        require(db.update("""
            update member_passkey set counter=? where credential=? and uid=? and (counter<? or (counter=0 and ?=0))
            """,count,result.getCredentialId().getBytes(),user.id(),count,count)==1,403,"设备已失效");
        return m.sessions.start(user,"passkey",r,res);
    }
}
