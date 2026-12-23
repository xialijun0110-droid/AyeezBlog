package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import java.util.*;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import tools.jackson.databind.json.JsonMapper;

@Service
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class MailCodes {
    private final AuthPolicy p;
    private final URI api;
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    MailCodes(AuthPolicy p,@Value("${xia.auth.mail-api:https://api.brevo.com/v3/smtp/email}") URI api) {
        this.p=p;
        this.api=api;
        if(!api.toString().equals("https://api.brevo.com/v3/smtp/email") &&
                !(p.local && "127.0.0.1".equals(api.getHost()))) throw new IllegalArgumentException("发信地址不可信");
    }
    boolean ready(){return !p.mailKey.isBlank()&&!p.sender.isBlank();}
    static String email(Map<String,String> body) {
        String mail=field(body,"email").strip().toLowerCase(Locale.ROOT);
        require(mail.length()<=254 && mail.matches("[a-z0-9_+.%'-]+@[a-z0-9.-]+[.][a-z]{2,63}"),400,"邮箱格式不正确");
        return mail;
    }
    String send(String mail,String purpose,String ip) {
        require(ready(),503,"尚未配置邮件服务");
        require(Set.of("login","register","bind","reset").contains(purpose),400,"验证码用途错误");
        p.limit("mail-ip:"+ip,20,3600);
        p.limit("mail-hour:"+mail,5,3600);
        p.limit("mail-day:"+mail,10,86400);
        p.limit("mail-total",200,86400);
        String lock=p.digest("mail-lock:"+mail);
        p.db.update("insert ignore into auth_quota values(?,0,0)",lock);
        require(p.db.update("update auth_quota set expires=? where digest=? and expires<=?",now()+60,lock,now())==1,
                429,"请在 60 秒后重新发送");
        String code=String.format(Locale.ROOT,"%06d",RNG.nextInt(1000000));
        String type="mail:"+purpose;
        p.db.update("delete from auth_challenge where subject=? and purpose=?",mail,type);
        String id=p.ticket(type,mail,p.digest(type+":"+mail+":"+code),300);
        var data=Map.of("sender",Map.of("name","XIA","email",p.sender),"to",List.of(Map.of("email",mail)),
                "subject","XIA 账号验证 · "+purpose,"textContent","本次验证码为 "+code+"，5 分钟内有效。请勿转发。如非本人操作，请忽略。");
        try {
            var request=HttpRequest.newBuilder(api).header("api-key",p.mailKey).header("Content-Type","application/json")
                    .timeout(Duration.ofSeconds(8)).POST(HttpRequest.BodyPublishers.ofString(
                            JsonMapper.builder().build().writeValueAsString(data))).build();
            int status=http.send(request,HttpResponse.BodyHandlers.discarding()).statusCode();
            if(status>=200 && status<300) return id;
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
          catch (java.io.IOException ignored) { /* 不输出服务商响应或邮件内容 */ }
        p.db.update("delete from auth_challenge where id=?",p.digest(id));
        throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_GATEWAY,"邮件发送失败，请稍后再试");
    }
    String verify(Map<String,String> b,String purpose) {
        String id=field(b,"ticket"),mail=email(b),type="mail:"+purpose;
        var row=p.challenge(id,type);
        String expected=p.digest(type+":"+mail+":"+field(b,"code"));
        if(!mail.equals(row.get("subject")) || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                row.get("proof").toString().getBytes(StandardCharsets.UTF_8))) p.failed(id);
        p.consume(id);
        return mail;
    }
}
