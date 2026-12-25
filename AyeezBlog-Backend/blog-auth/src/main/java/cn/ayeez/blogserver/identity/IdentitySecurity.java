package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.security.*;
import java.security.interfaces.*;
import java.security.spec.*;
import com.nimbusds.jose.jwk.*;
import com.nimbusds.jose.jwk.source.*;
import com.nimbusds.jose.proc.SecurityContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.*;
import org.springframework.core.annotation.Order;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.oauth2.server.authorization.OAuth2AuthorizationServerConfigurer;
import org.springframework.security.core.authority.FactorGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.client.registration.*;
import org.springframework.security.oauth2.client.web.*;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.authorization.*;
import org.springframework.security.oauth2.server.authorization.client.*;
import org.springframework.security.oauth2.server.authorization.settings.*;
import org.springframework.security.oauth2.server.authorization.token.*;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.*;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
@EnableWebSecurity
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class IdentitySecurity {
    private final AuthPolicy p;
    private final Sessions sessions;
    IdentitySecurity(AuthPolicy p,Sessions sessions){this.p=p;this.sessions=sessions;}

    @Bean RegisteredClientRepository clients(){return new JdbcRegisteredClientRepository(p.db);}
    @Bean OAuth2AuthorizationService grants(RegisteredClientRepository clients){
        return new JdbcOAuth2AuthorizationService(p.db,clients) {
            @Override public void save(OAuth2Authorization grant) {
                super.save(grant);
                if(grant.getAccessToken()!=null) notifyOwner(grant);
            }
            @Override public void remove(OAuth2Authorization grant) {
                super.remove(grant);
                if(grant.getAccessToken()!=null) notifyOwner(grant);
            }
            private void notifyOwner(OAuth2Authorization grant) {
                String owner=grant.getPrincipalName();
                if(owner.matches("[1-9][0-9]{0,17}")) p.inboxChanged(Long.parseLong(owner));
            }
        };
    }
    @Bean OAuth2AuthorizationConsentService consents(RegisteredClientRepository clients){
        return new JdbcOAuth2AuthorizationConsentService(p.db,clients);
    }
    @Bean AuthorizationServerSettings settings() {
        return AuthorizationServerSettings.builder().issuer(p.issuer).build();
    }
    @Bean com.nimbusds.jose.jwk.RSAKey signing(@Value("${xia.auth.signing-key}") String encoded) throws Exception {
        var factory=KeyFactory.getInstance("RSA");
        var key=(RSAPrivateCrtKey)factory.generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(encoded)));
        if(key.getModulus().bitLength()<2048) throw new IllegalArgumentException("签名密钥长度不足");
        var pub=(RSAPublicKey)factory.generatePublic(new RSAPublicKeySpec(key.getModulus(),key.getPublicExponent()));
        return new com.nimbusds.jose.jwk.RSAKey.Builder(pub).privateKey(key).keyIDFromThumbprint().build();
    }
    @Bean JWKSource<SecurityContext> keys(com.nimbusds.jose.jwk.RSAKey key){
        return new ImmutableJWKSet<>(new JWKSet(key));
    }
    @Bean JwtDecoder decoder(com.nimbusds.jose.jwk.RSAKey key) throws Exception {
        var decoder=NimbusJwtDecoder.withPublicKey(key.toRSAPublicKey()).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(p.issuer));
        return decoder;
    }
    @Bean OAuth2TokenCustomizer<JwtEncodingContext> claims(){
        return ctx->{
            var a=sessions.find("id",Long.parseLong(ctx.getPrincipal().getName()));
            if(a==null || !a.active() || !allowed(a,ctx.getAuthorizedScopes()))
                throw new org.springframework.security.oauth2.core.OAuth2AuthenticationException("access_denied");
            if("id_token".equals(ctx.getTokenType().getValue())){
                if(ctx.getAuthorizedScopes().contains("profile")) {
                    String nickname=p.db.queryForObject("select nickname from user where id=?",String.class,a.id());
                    ctx.getClaims().claim("preferred_username",publicNickname(nickname,a.username()));
                }
                if(ctx.getAuthorizedScopes().contains("email") && a.email()!=null)
                    ctx.getClaims().claim("email",a.email()).claim("email_verified",true);
            }
        };
    }
    private boolean allowed(Sessions.Account a,Collection<String> requested){
        Set<String> allowed=sessions.permissions(a);
        allowed.addAll(Set.of("openid","profile","email"));
        return allowed.containsAll(requested);
    }

    @Bean @Order(1)
    SecurityFilterChain authorization(HttpSecurity http)throws Exception{
        var server=new OAuth2AuthorizationServerConfigurer();
        http.securityMatcher(server.getEndpointsMatcher())
            .with(server,s->s.authorizationEndpoint(a->a.consentPage(p.issuer+"/api/auth/consent")).oidc(o->{}))
            .authorizeHttpRequests(a->a.anyRequest().authenticated())
            .securityContext(c->c.securityContextRepository(new NullSecurityContextRepository()))
            .requestCache(c->c.disable())
            .addFilterAfter(new Boundary(),SecurityContextHolderFilter.class)
            .exceptionHandling(e->e.authenticationEntryPoint((r,response,error)->{
                if(!"/oauth2/authorize".equals(r.getServletPath()) || !"GET".equals(r.getMethod())){
                    response.sendError(401);return;
                }
                String target="/oauth2/authorize?"+r.getQueryString();
                response.sendRedirect(p.issuer+"/account?continue="+URLEncoder.encode(target,StandardCharsets.UTF_8));
            }));
        return http.build();
    }

    @Bean @Order(2)
    SecurityFilterChain application(HttpSecurity http,Providers social)throws Exception {
        http.securityMatcher("/admin/**","/auth/**","/oauth2/authorization/**","/login/oauth2/**")
            .securityContext(c->c.securityContextRepository(new NullSecurityContextRepository()))
            .requestCache(c->c.disable())
            .csrf(c->c.ignoringRequestMatchers("/auth/**","/admin/**"))
            .authorizeHttpRequests(a->a.anyRequest().permitAll())
            .addFilterAfter(new Boundary(),SecurityContextHolderFilter.class);
        if(!social.names().isEmpty()){
            var clients=new InMemoryClientRegistrationRepository(List.copyOf(social.registrations.values()));
            var resolver=new DefaultOAuth2AuthorizationRequestResolver(clients,"/oauth2/authorization");
            resolver.setAuthorizationRequestCustomizer(OAuth2AuthorizationRequestCustomizers.withPkce());
            http.oauth2Login(c->c.clientRegistrationRepository(clients)
                    .authorizedClientRepository(Providers.TRANSIENT)
                    .authorizationEndpoint(e->e.authorizationRequestResolver(resolver))
                    .successHandler(social::success).failureHandler((r,res,e)->social.failure(r,res)));
        }
        return http.build();
    }

    final class Boundary extends OncePerRequestFilter {
        @Override protected void doFilterInternal(HttpServletRequest r,HttpServletResponse res,FilterChain next)
                throws ServletException,IOException {
            String path=r.getServletPath();
            boolean admin=path.startsWith("/admin/");
            if(admin || path.startsWith("/auth/")){
                res.setHeader("Cache-Control","no-store");
                if(!Set.of("GET","HEAD").contains(r.getMethod())){
                    String origin=r.getHeader("Origin");
                    if(!(p.issuer.equals(origin) || (p.local && "http://localhost:45174".equals(origin)) || (!p.adminOrigin.isBlank() && p.adminOrigin.equals(origin)))
                            || !"1".equals(r.getHeader("X-Ayeez-Admin-Request"))){
                        res.sendError(403);return;
                    }
                }
                if(admin && !("/admin/login".equals(path) && r.getMethod().equals("POST"))){
                    var a=sessions.current(r);
                    if(a==null || !a.admin()){res.sendError(a==null?401:403);return;}
                }
            }
            if("/oauth2/authorize".equals(path)){
                if ("POST".equals(r.getMethod()) && !p.issuer.equals(r.getHeader("Origin"))) {
                    res.sendError(403);return;
                }
                var a=sessions.current(r);
                if(a!=null){
                    for(String scopes:Optional.ofNullable(r.getParameterValues("scope")).orElse(new String[0]))
                        if(!allowed(a,Arrays.asList(scopes.split(" +")))){
                            res.setStatus(403);
                            res.setContentType("text/html;charset=UTF-8");
                            res.getWriter().write("""
                                <!doctype html><html lang="zh-CN"><meta charset="utf-8">
                                <meta name="viewport" content="width=device-width,initial-scale=1">
                                <title>权限不足 · XIA</title><style>:root{color-scheme:light dark}
                                main{max-width:420px;margin:14vh auto;padding:24px;font:16px/1.7 system-ui}</style>
                                <main><b>XIA / CONNECT</b><h2>当前账号没有所需权限</h2>
                                <p>读者账号可以阅读博客。进入 XIA-MCP 工作台需要站点管理员登录。</p>
                                <a href="/account">前往安全中心切换账号 ↗</a></main></html>
                                """);
                            return;
                        }
                    SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                            ""+a.id(),null,List.of(FactorGrantedAuthority.withFactor("XIA")
                                    .issuedAt(java.time.Instant.ofEpochSecond(p.db.queryForObject(
                                            "select created from auth_session where digest=?",Long.class,sessions.hash(r)))).build())));
                }
            }
            next.doFilter(r,res);
        }
    }
}
