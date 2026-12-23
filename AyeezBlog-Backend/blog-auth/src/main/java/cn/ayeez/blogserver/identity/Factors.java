package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.qrcode.QRCodeWriter;
import org.apache.commons.codec.binary.Base32;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.security.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.*;

@Service
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class Factors {
    private final AuthPolicy policy;
    private final JdbcTemplate db;

    Factors(AuthPolicy policy,@Value("${hm.admin.totp-hex:}") String legacy,
            @Value("${xia.auth.legacy-username:admin}") String owner) {
        this.policy=policy;
        db=policy.db;
        // 只迁移明确指定的原管理员，不允许为所有管理员套用一份密钥。
        if (!legacy.isBlank()) {
            var ids=db.queryForList("select id from user where role=1 and username=?",Long.class,owner);
            if(ids.size()==1 && !enabled(ids.getFirst())) {
                byte[] key=HexFormat.of().parseHex(legacy);
                if(key.length!=20) throw new IllegalStateException("原验证器配置无效");
                db.update("insert into auth_factor(uid,secret) values(?,?)",ids.getFirst(),policy.factor(ids.getFirst(),key,true));
            }
        }
    }
    boolean enabled(long id) {
        return db.queryForObject("select count(*) from auth_factor where uid=?",Integer.class,id)>0;
    }
    static long step(byte[] key,String code,long timestamp) {
        if(code==null || !code.matches("[0-9]{6}")) return -1;
        try {
            Mac mac=Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key,"HmacSHA1"));
            for (long i=timestamp/30-1;i<=timestamp/30+1;i++) {
                byte[] h=mac.doFinal(ByteBuffer.allocate(8).putLong(i).array());
                int n=(ByteBuffer.wrap(h,h[h.length-1]&15,4).getInt()&Integer.MAX_VALUE)%1000000;
                if(MessageDigest.isEqual(String.format(Locale.ROOT,"%06d",n).getBytes(StandardCharsets.US_ASCII),
                        code.getBytes(StandardCharsets.US_ASCII))) return i;
            }
            return -1;
        } catch (GeneralSecurityException ex) { throw new IllegalStateException(ex); }
    }
    boolean verify(long id,String code) {
        var encrypted=db.queryForList("select secret from auth_factor where uid=?",byte[].class,id);
        if(encrypted.isEmpty()) return false;
        long step=step(policy.factor(id,encrypted.getFirst(),false),code,now());
        return step>=0 && db.update("update auth_factor set last_step=? where uid=? and last_step<? and secret=?",
                step,id,step,encrypted.getFirst())==1;
    }
    boolean recover(long id,String code) {
        return db.update("delete from auth_recovery where uid=? and digest=?",id,policy.digest("recover:"+id+":"+code))==1;
    }
    Map<String, Object> begin(long id) {
        return begin(id, "setup");
    }

    Map<String, Object> beginFirst(long id) {
        require(!enabled(id), 409, "已有验证器，请重新登录");
        return begin(id, "first-setup");
    }

    private Map<String, Object> begin(long id, String purpose) {
        byte[] key=bytes(20);
        String secret=new Base32().encodeToString(key);
        String qr="otpauth://totp/XIA:"+id+"?secret="+secret+"&issuer=XIA&period=30&digits=6";
        com.google.zxing.common.BitMatrix matrix;
        try {
            matrix = new QRCodeWriter().encode(qr, BarcodeFormat.QR_CODE, 1, 1);
        } catch (com.google.zxing.WriterException e) {
            throw new IllegalStateException("无法生成绑定二维码", e);
        }
        StringBuilder path=new StringBuilder();
        for(int y=0;y<matrix.getHeight();y++) for(int x=0;x<matrix.getWidth();x++)
            if(matrix.get(x,y)) path.append("M").append(x).append(' ').append(y).append("h1v1h-1z");
        String proof=Base64.getEncoder().encodeToString(policy.factor(id,key,true));
        return Map.of("secret",secret,"size",matrix.getWidth(),"path",path,
                "ticket",policy.ticket(purpose,Long.toString(id),proof,300));
    }
    // 只有验证码错误需要保留失败次数，其余异常要回滚绑定和恢复码。
    private static final class WrongCode extends org.springframework.web.server.ResponseStatusException {
        WrongCode() { super(org.springframework.http.HttpStatus.BAD_REQUEST, "动态码错误，请检查 XIA 条目或等待下一组数字"); }
    }

    @Transactional(noRollbackFor = WrongCode.class)
    public List<String> enable(long id, String raw, String code) {
        var ticket = policy.challenge(raw, "setup");
        require(ticket.get("subject").equals(Long.toString(id)), 403, "验证请求不匹配");
        return finish(id, raw, ticket, code, false);
    }

    @Transactional(noRollbackFor = WrongCode.class)
    public List<String> enroll(String raw, String code) {
        var ticket = policy.challenge(raw, "first-setup");
        long id = Long.parseLong(ticket.get("subject").toString());
        var active = db.queryForList("select id from user where id=? and role=1 and status=1 for update", Long.class, id);
        require(active.size() == 1 && !enabled(id), 403, "账号状态已变更，请重新登录");
        return finish(id, raw, ticket, code, true);
    }

    private List<String> finish(long id, String raw, Map<String,Object> ticket, String code, boolean first) {
        byte[] sealed = Base64.getDecoder().decode(ticket.get("proof").toString());
        long step = step(policy.factor(id, sealed, false), code, now());
        if (step < 0) {
            db.update("update auth_challenge set attempts=attempts+1 where id=? and attempts<5", policy.digest(raw));
            throw new WrongCode();
        }
        policy.consume(raw);
        // 首次绑定的短期票据不能覆盖已有设备，即使另一个窗口刚完成了绑定。
        if (first) {
            db.update("insert into auth_factor(uid,secret,last_step) values(?,?,?)", id, sealed, step);
        } else {
            db.update("replace into auth_factor(uid,secret,last_step) values(?,?,?)", id, sealed, step);
        }
        db.update("delete from auth_challenge where subject=? and purpose in ('setup','first-setup','mfa')",
                Long.toString(id));
        return regenerate(id);
    }
    @Transactional
    public List<String> regenerate(long id) {
        require(enabled(id),400,"尚未开启验证器");
        db.update("delete from auth_recovery where uid=?",id);
        List<String> codes=new ArrayList<>();
        for(int i=0;i<10;i++) codes.add(random().substring(0,16));
        db.batchUpdate("insert into auth_recovery values(?,?)",codes,10,(ps,c)->{
            ps.setLong(1,id);
            ps.setString(2,policy.digest("recover:"+id+":"+c));
        });
        return codes;
    }
}
