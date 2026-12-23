package cn.ayeez.blogserver.identity;

import jakarta.annotation.PreDestroy;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.Collectors;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class MessageStream {
    private final Sessions sessions;
    private final Set<Client> clients=ConcurrentHashMap.newKeySet();
    private final Set<Long> pending=new HashSet<>();
    private final ScheduledExecutorService worker=Executors.newScheduledThreadPool(2,
            Thread.ofPlatform().daemon().name("inbox-sse-",0).factory());

    MessageStream(Sessions sessions) {
        this.sessions=sessions;
        worker.scheduleWithFixedDelay(() -> send(List.copyOf(clients),true),20,20,TimeUnit.SECONDS);
    }

    @GetMapping(value="/auth/center/messages/stream",produces=MediaType.TEXT_EVENT_STREAM_VALUE)
    SseEmitter subscribe(@RequestParam long viewer,HttpServletRequest request,HttpServletResponse response) throws IOException {
        String hash=sessions.hash(request);
        if(!Long.valueOf(viewer).equals(sessions.sessionOwner(hash))) {
            // EventSource 收到 204 后停止重连。
            response.setStatus(204);
            return null;
        }
        response.setHeader("Cache-Control","no-store, no-transform");
        response.setHeader("X-Accel-Buffering","no");
        Client client=new Client(viewer,hash);
        SseEmitter stream=client.stream;
        stream.onCompletion(() -> clients.remove(client));
        stream.onTimeout(client::close);
        stream.onError(error -> clients.remove(client));
        clients.add(client);
        try {
            stream.send(SseEmitter.event().comment("connected").reconnectTime(3000));
        } catch(IOException | RuntimeException e) {
            clients.remove(client);
            throw e;
        }
        return stream;
    }

    // 有事务时等提交后再提示客户端重新读取，避免读到旧数据。短时间内的多次变化合并发送。
    @TransactionalEventListener(fallbackExecution=true)
    synchronized void changed(AuthPolicy.InboxChanged event) {
        if(clients.isEmpty() || worker.isShutdown()) return;
        if(pending.isEmpty()) worker.schedule(this::flush,100,TimeUnit.MILLISECONDS);
        pending.add(event.uid());
    }

    private void flush() {
        Set<Long> recipients;
        synchronized(this) {
            recipients=Set.copyOf(pending);
            pending.clear();
        }
        send(clients.stream().filter(c -> recipients.contains(0L) || recipients.contains(c.uid)).toList(),false);
    }

    private void send(List<Client> targets,boolean heartbeat) {
        if(targets.isEmpty()) return;
        try {
            var owners=sessions.activeOwners(targets.stream().map(c -> c.hash).collect(Collectors.toSet()));
            for(Client client:targets) {
                client.send(heartbeat,Long.valueOf(client.uid).equals(owners.get(client.hash)));
            }
        } catch(RuntimeException error) {
            // 校验暂时不可用时断开，浏览器重连后补读列表。
            for(Client client:targets) if(clients.remove(client)) client.stream.completeWithError(error);
        }
    }

    private final class Client {
        final long uid;
        final String hash;
        final SseEmitter stream=new SseEmitter(0L);

        Client(long uid,String hash) {
            this.uid=uid;
            this.hash=hash;
        }

        void send(boolean heartbeat,boolean active) {
            if(!clients.contains(this)) return;
            try {
                if(!active) {
                    stream.send(SseEmitter.event().name("expired").data("1"));
                    close();
                    return;
                }
                // 只发送变更信号，正文和未读状态由原消息接口按当前权限返回。
                stream.send(heartbeat ? SseEmitter.event().comment("ping")
                        : SseEmitter.event().name("inbox").data("1"));
            } catch(IOException | IllegalStateException disconnected) {
                clients.remove(this);
            } catch(RuntimeException error) {
                if(clients.remove(this)) stream.completeWithError(error);
            }
        }

        void close() {
            if(clients.remove(this)) stream.complete();
        }
    }

    @PreDestroy
    void stop() {
        worker.shutdownNow();
        clients.forEach(Client::close);
    }
}
