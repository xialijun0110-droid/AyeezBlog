-- 一次性升级。备份后在目标库执行，先确认管理员唯一、用户名无重复。
-- 旧版 role、status、密码及管理员 ID 原样保留。关闭 XIA_AUTH_ENABLED 即可回退旧入口。
ALTER TABLE `user`
    MODIFY password VARCHAR(255) NULL,
    ADD email VARCHAR(254) NULL,
    ADD verified_at DATETIME NULL,
    ADD avatar VARCHAR(1024) NULL,
    ADD last_login_at DATETIME NULL,
    ADD password_changed_at DATETIME NULL,
    ADD created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    ADD UNIQUE KEY uq_username(username),
    ADD UNIQUE KEY uq_email(email);

CREATE TABLE auth_identity (
    provider VARCHAR(20) NOT NULL, subject VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    uid BIGINT NOT NULL, PRIMARY KEY(provider,subject), UNIQUE(uid,provider)
);
CREATE TABLE auth_factor (
    uid BIGINT PRIMARY KEY, secret VARBINARY(256) NOT NULL, last_step BIGINT NOT NULL DEFAULT -1
);
CREATE TABLE auth_recovery (
    uid BIGINT NOT NULL, digest CHAR(64) NOT NULL, PRIMARY KEY(uid,digest)
);
CREATE TABLE auth_session (
    digest CHAR(64) PRIMARY KEY, uid BIGINT NOT NULL, method VARCHAR(32) NOT NULL,
    agent VARCHAR(200) NOT NULL, created BIGINT NOT NULL, seen BIGINT NOT NULL, expires BIGINT NOT NULL,
    INDEX(uid), INDEX(expires)
);
CREATE TABLE auth_challenge (
    id CHAR(64) PRIMARY KEY, purpose VARCHAR(32) NOT NULL, subject VARCHAR(254) NOT NULL,
    proof VARCHAR(512) NOT NULL, attempts INT NOT NULL DEFAULT 0, expires BIGINT NOT NULL,
    INDEX(purpose,subject), INDEX(expires)
);
CREATE TABLE auth_quota (
    digest CHAR(64) PRIMARY KEY, hits INT NOT NULL, expires BIGINT NOT NULL, INDEX(expires)
);
CREATE TABLE auth_event (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, uid BIGINT, action VARCHAR(50) NOT NULL,
    source VARCHAR(64) NOT NULL, device VARCHAR(200) NOT NULL, created DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX(uid,created), INDEX(created)
);
CREATE TABLE auth_role (
    role_id TINYINT PRIMARY KEY, title VARCHAR(40) NOT NULL
);
INSERT INTO auth_role VALUES(0,'读者'),(1,'管理员'),(2,'编辑');
CREATE TABLE auth_permission (
    role_id TINYINT NOT NULL, permission VARCHAR(60) NOT NULL, PRIMARY KEY(role_id,permission)
);
INSERT INTO auth_permission VALUES(0,'blog:read'),(2,'blog:read'),(2,'blog:draft'),
(1,'blog:read'),(1,'blog:draft'),(1,'mcp:access'),(1,'admin:manage');

-- 以下为 Spring Security 7.0.8 的标准 JDBC 授权表（Apache-2.0）。

CREATE TABLE oauth2_authorization_consent (
    registered_client_id varchar(100) NOT NULL,
    principal_name varchar(200) NOT NULL,
    authorities varchar(1000) NOT NULL,
    PRIMARY KEY (registered_client_id, principal_name)
);

CREATE TABLE oauth2_authorization (
    id varchar(100) NOT NULL,
    registered_client_id varchar(100) NOT NULL,
    principal_name varchar(200) NOT NULL,
    authorization_grant_type varchar(100) NOT NULL,
    authorized_scopes varchar(1000) DEFAULT NULL,
    attributes blob DEFAULT NULL,
    state varchar(500) DEFAULT NULL,
    authorization_code_value blob DEFAULT NULL,
    authorization_code_issued_at timestamp DEFAULT NULL,
    authorization_code_expires_at timestamp DEFAULT NULL,
    authorization_code_metadata blob DEFAULT NULL,
    access_token_value blob DEFAULT NULL,
    access_token_issued_at timestamp DEFAULT NULL,
    access_token_expires_at timestamp DEFAULT NULL,
    access_token_metadata blob DEFAULT NULL,
    access_token_type varchar(100) DEFAULT NULL,
    access_token_scopes varchar(1000) DEFAULT NULL,
    oidc_id_token_value blob DEFAULT NULL,
    oidc_id_token_issued_at timestamp DEFAULT NULL,
    oidc_id_token_expires_at timestamp DEFAULT NULL,
    oidc_id_token_metadata blob DEFAULT NULL,
    refresh_token_value blob DEFAULT NULL,
    refresh_token_issued_at timestamp DEFAULT NULL,
    refresh_token_expires_at timestamp DEFAULT NULL,
    refresh_token_metadata blob DEFAULT NULL,
    user_code_value blob DEFAULT NULL,
    user_code_issued_at timestamp DEFAULT NULL,
    user_code_expires_at timestamp DEFAULT NULL,
    user_code_metadata blob DEFAULT NULL,
    device_code_value blob DEFAULT NULL,
    device_code_issued_at timestamp DEFAULT NULL,
    device_code_expires_at timestamp DEFAULT NULL,
    device_code_metadata blob DEFAULT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE oauth2_registered_client (
    id varchar(100) NOT NULL,
    client_id varchar(100) NOT NULL,
    client_id_issued_at timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
    client_secret varchar(200) DEFAULT NULL,
    client_secret_expires_at timestamp DEFAULT NULL,
    client_name varchar(200) NOT NULL,
    client_authentication_methods varchar(1000) NOT NULL,
    authorization_grant_types varchar(1000) NOT NULL,
    redirect_uris varchar(1000) DEFAULT NULL,
    post_logout_redirect_uris varchar(1000) DEFAULT NULL,
    scopes varchar(1000) NOT NULL,
    client_settings varchar(2000) NOT NULL,
    token_settings varchar(2000) NOT NULL,
    PRIMARY KEY (id)
);

ALTER TABLE oauth2_registered_client ADD UNIQUE KEY uq_client(client_id);
ALTER TABLE oauth2_authorization ADD INDEX ix_user(principal_name), ADD INDEX ix_client(registered_client_id);
