package cn.ayeez.blogserver.identity;

import jakarta.servlet.http.HttpServletRequest;
import java.io.*;
import java.net.*;
import java.net.http.*;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.*;
import org.apache.catalina.startup.Tomcat;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.transaction.event.TransactionalEventListenerFactory;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.DispatcherServlet;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import static org.junit.jupiter.api.Assertions.*;

class MessageStreamTest {
    // 只加载消息流端点，模拟两个会话，不加载业务应用、数据源或定时任务。
    @EnableWebMvc
    static class Fixture {
        @Bean static TransactionalEventListenerFactory eventFactory() {
            return new TransactionalEventListenerFactory();
        }
        @Bean MessageStream stream() {
            var db=new JdbcTemplate() {
                @Override public List<Map<String,Object>> queryForList(String sql) { return List.of(); }
                @Override public void query(String sql,RowCallbackHandler handler) {}
            };
            var policy=new AuthPolicy(db,event -> {},"http://localhost:45173",
                    Base64.getEncoder().encodeToString(new byte[32]));
            return new MessageStream(new Sessions(policy,null) {
                @Override String hash(HttpServletRequest request) { return request.getHeader("Session"); }
                @Override Map<String,Long> activeOwners(Set<String> hashes) { return Map.of("1",1L,"2",2L); }
                @Override Long sessionOwner(String hash) { return Long.valueOf(hash); }
            });
        }
    }

    @Test @Timeout(20)
    void streamsOnlyCommittedChangesToTheirRecipients(@TempDir Path dir) throws Exception {
        var server=new Tomcat();
        server.setBaseDir(dir.toString());
        server.setPort(0);
        server.getConnector().setProperty("address","127.0.0.1");
        var app=server.addContext("",dir.toString());
        var context=new AnnotationConfigWebApplicationContext();
        context.register(Fixture.class);
        Tomcat.addServlet(app,"mvc",new DispatcherServlet(context)).setAsyncSupported(true);
        app.addServletMappingDecoded("/","mvc");
        try {
            server.start();
            String url="http://127.0.0.1:"+server.getConnector().getLocalPort()+"/auth/center/messages/stream?viewer=";
            try(var http=HttpClient.newHttpClient()) {
                var denied=http.send(HttpRequest.newBuilder(URI.create(url+2)).header("Session","1").build(),
                        HttpResponse.BodyHandlers.discarding());
                assertEquals(204,denied.statusCode());
                try(var one=subscribe(http,url,1);var two=subscribe(http,url,2)) {
                    // 模拟事务边界，回滚不能通知，提交前也不能提前查询。
                    publish(context,one,TransactionSynchronization.STATUS_ROLLED_BACK);
                    assertNull(one.poll(250,TimeUnit.MILLISECONDS));
                    publish(context,one,TransactionSynchronization.STATUS_COMMITTED);
                    assertEquals("event:inbox",one.poll(3,TimeUnit.SECONDS));
                    assertNull(two.poll(250,TimeUnit.MILLISECONDS));
                    context.publishEvent(new AuthPolicy.InboxChanged(0));
                    assertEquals("event:inbox",one.poll(3,TimeUnit.SECONDS));
                    assertEquals("event:inbox",two.poll(3,TimeUnit.SECONDS));
                    context.getBean(MessageStream.class).stop();
                    assertEquals("closed",one.poll(3,TimeUnit.SECONDS));
                    assertEquals("closed",two.poll(3,TimeUnit.SECONDS));
                }
            }
        } finally {
            server.stop();
            server.destroy();
            context.close();
        }
    }

    private void publish(AnnotationConfigWebApplicationContext context,Feed one,int status) throws Exception {
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            context.publishEvent(new AuthPolicy.InboxChanged(1));
            assertNull(one.poll(200,TimeUnit.MILLISECONDS));
            TransactionSynchronizationManager.getSynchronizations().forEach(sync -> sync.afterCompletion(status));
        } finally {
            TransactionSynchronizationManager.clear();
        }
    }

    record Feed(InputStream body,BlockingQueue<String> events) implements AutoCloseable {
        String poll(long time,TimeUnit unit) throws InterruptedException { return events.poll(time,unit); }
        public void close() throws IOException { body.close(); }
    }
    private Feed subscribe(HttpClient http,String url,int user) throws Exception {
        var response=http.send(HttpRequest.newBuilder(URI.create(url+user)).header("Session",""+user).build(),
                HttpResponse.BodyHandlers.ofInputStream());
        assertEquals(200,response.statusCode());
        assertEquals("no",response.headers().firstValue("X-Accel-Buffering").orElseThrow());
        var events=new LinkedBlockingQueue<String>();
        Thread.startVirtualThread(() -> {
            try(var reader=new BufferedReader(new InputStreamReader(response.body()))) {
                String line;
                while((line=reader.readLine())!=null) if(line.startsWith("event:")) events.add(line);
            } catch(IOException disconnected) {
                events.add("disconnected");
            } finally {
                events.add("closed");
            }
        });
        return new Feed(response.body(),events);
    }
}
