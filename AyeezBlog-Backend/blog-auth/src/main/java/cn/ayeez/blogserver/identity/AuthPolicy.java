package cn.ayeez.blogserver.identity;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.jdbc.core.JdbcTemplate;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicLong;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.nio.ByteBuffer;

@Component
class AuthModeGuard {
    AuthModeGuard(@Value("${xia.auth.enabled:false}") String mode) {
        if(!Set.of("true","false").contains(mode.toLowerCase(Locale.ROOT)))
            throw new IllegalStateException("XIA_AUTH_ENABLED 必须为 true 或 false");
    }
}

@Component
@ConditionalOnProperty(name="xia.auth.enabled", havingValue="true")
class AuthPolicy {
    static final SecureRandom RNG = new SecureRandom();
    final String issuer;
    final boolean local;
    final JdbcTemplate db;
    private final byte[] key;
    final AtomicLong cleanup = new AtomicLong();
    @Value("${hm.admin.origin:}") String adminOrigin;
    @Value("${xia.auth.registration:false}") boolean registration;
    @Value("${xia.auth.brevo-key:}") String mailKey;
    @Value("${xia.auth.sender:}") String sender;

    private final ApplicationEventPublisher events;
    // uid=0 表示公共消息，个人消息只通知对应用户。
    record InboxChanged(long uid) {}
    void inboxChanged(long uid) {
        events.publishEvent(new InboxChanged(uid));
    }

    AuthPolicy(JdbcTemplate db, ApplicationEventPublisher events, @Value("${xia.auth.issuer}") String issuer,
               @Value("${xia.auth.master-key}") String master) {
        this.db = db;
        this.events = events;
        this.issuer = issuer;
        local = issuer.matches("http://(localhost|127[.]0[.]0[.]1):[0-9]+");
        var uri = URI.create(issuer);
        if (!local && (!issuer.startsWith("https://") || uri.getHost()==null ||
                !issuer.equals("https://"+uri.getRawAuthority()) || uri.getUserInfo()!=null))
            throw new IllegalStateException("请设置正确的 XIA_AUTH_ISSUER");
        key = Base64.getDecoder().decode(master);
        if (key.length != 32) throw new IllegalStateException("认证主密钥须为 32 字节");
        db.queryForList("select digest from auth_session limit 0");
        // 防止误换主密钥后所有人都无法验证。
        db.query("select uid,secret from auth_factor limit 1",(org.springframework.jdbc.core.RowCallbackHandler)
                row -> factor(row.getLong(1),row.getBytes(2),false));
    }

    static long now() { return Instant.now().getEpochSecond(); }
    static byte[] bytes(int length) {
        byte[] value = new byte[length];
        RNG.nextBytes(value);
        return value;
    }
    static String random() { return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes(32)); }
    static void require(boolean ok, int status, String message) {
        if (!ok) throw new ResponseStatusException(HttpStatus.valueOf(status),message);
    }
    static String field(Map<String,String> body,String name) {
        String s = body.get(name);
        require(s!=null && !s.isBlank() && s.length()<=512,400,"请填写完整的信息");
        return s;
    }
    // 早期第三方注册可能把登录名写进昵称。对外展示时也要过滤这类存量数据。
    static String publicNickname(String nickname,String username) {
        String name=Objects.toString(nickname,"").strip();
        if(name.isEmpty() || name.equalsIgnoreCase(username) || name.equalsIgnoreCase("@"+username)) return "用户";
        return name;
    }
    String digest(String value) {
        try {
            Mac mac=Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key,"HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException ex) { throw new IllegalStateException(ex); }
    }
    // 密钥按账号绑定，避免密文跨账号复用。
    byte[] factor(long uid,byte[] data,boolean encrypt) {
        try {
            byte[] iv=encrypt?bytes(12):Arrays.copyOf(data,12);
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            c.init(encrypt?Cipher.ENCRYPT_MODE:Cipher.DECRYPT_MODE,new SecretKeySpec(
                    HexFormat.of().parseHex(digest("totp-encryption")),"AES"),new GCMParameterSpec(128,iv));
            c.updateAAD(ByteBuffer.allocate(8).putLong(uid).array());
            return encrypt?ByteBuffer.allocate(data.length+28).put(iv).put(c.doFinal(data)).array()
                    :c.doFinal(data,12,data.length-12);
        } catch (GeneralSecurityException ex) { throw new IllegalStateException("验证器密钥不可用",ex); }
    }
    void limit(String name,int max,int seconds) {
        long window=now()/seconds;
        String hash=digest("quota:"+name+":"+window);
        db.update("insert into auth_quota values(?,1,?) on duplicate key update hits=hits+1",hash,(window+1)*seconds);
        require(db.queryForObject("select hits from auth_quota where digest=?",Integer.class,hash)<=max,
                429,"操作过于频繁，请稍后重试");
        long last=cleanup.get();
        if (now()-last>3600 && cleanup.compareAndSet(last,now())) {
            for (String table:List.of("auth_quota","auth_challenge","auth_session"))
                db.update("delete from "+table+" where expires<? limit 500", now());
            db.update("delete from auth_event where created < now() - interval 30 day limit 500");
            db.update("delete from oauth2_authorization where coalesce(refresh_token_expires_at,access_token_expires_at,authorization_code_expires_at) < now() - interval 1 day limit 500");
        }
    }
    String agent(HttpServletRequest request) {
        String ua=Objects.toString(request.getHeader("User-Agent"),"");
        return ua.substring(0,Math.min(ua.length(),190));
    }
    void audit(Long uid,String action,HttpServletRequest request) {
        db.update("insert into auth_event(uid,action,source,device) values(?,?,?,?)",
                uid,action,request.getRemoteAddr(),agent(request));
        if(uid!=null && uid>0 && !action.startsWith("attempt:")) inboxChanged(uid);
    }
    String ticket(String purpose,String subject,String proof,int ttl) {
        String raw=random();
        db.update("insert into auth_challenge values(?,?,?,?,0,?)",digest(raw),purpose,subject,proof,now()+ttl);
        return raw;
    }
    Map<String,Object> challenge(String raw,String purpose) {
        var rows=db.queryForList("select subject,proof from auth_challenge where id=? and purpose=? and attempts<5 and expires>?",digest(raw),purpose,now());
        require(rows.size()==1,400,"验证已过期，请重新操作");
        return rows.getFirst();
    }
    void consume(String raw) {
        require(db.update("delete from auth_challenge where id=? and attempts<5 and expires>?",digest(raw),now())==1,400,"验证已失效");
    }
    void failed(String raw) {
        db.update("update auth_challenge set attempts=attempts+1 where id=?",digest(raw));
        require(false,400,"验证码无效或已过期");
    }
}
