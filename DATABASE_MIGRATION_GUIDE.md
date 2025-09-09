# 数据库迁移部署指南

## 📊 数据库迁移策略

### 方案一：使用Docker初始化脚本（推荐）

将初始化数据打包到Docker镜像中，服务启动时自动执行。

### 方案二：手动SQL导入

在服务器上手动执行SQL脚本进行数据初始化。

## 🚀 方案一：Docker自动初始化（推荐）

### 1. 创建数据库初始化目录

```bash
mkdir -p database-init
```

### 2. 整理初始化脚本

将所有数据库初始化脚本放入 `database-init/` 目录：

```
database-init/
├── 001-create-tables.sql          # 基础表结构创建
├── 002-create-secure-tables.sql   # 安全地址表
├── 003-admin-init.sql             # 管理员初始化数据
├── 004-seed-data.sql              # 种子数据（企业、钱包地址）
├── 005-contract-addresses.sql     # 合约地址配置（Wallet Factory等）
└── 999-final-setup.sql            # 最终设置和优化
```

### 3. 修改Docker Compose配置

更新 `docker-compose.yml` 中的PostgreSQL配置：

```yaml
services:
  postgres:
    image: postgres:15-alpine
    container_name: zk-saas-postgres
    restart: unless-stopped
    environment:
      POSTGRES_DB: paymaster_saas
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_INITDB_ARGS: "--encoding=UTF8 --locale=C"
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      # 添加初始化脚本挂载
      - ./database-init:/docker-entrypoint-initdb.d:ro
    networks:
      - zk-saas-network
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d paymaster_saas"]
      interval: 10s
      timeout: 5s
      retries: 5
```

### 4. 启动服务

```bash
# 启动数据库（会自动执行初始化脚本）
docker-compose up -d postgres

# 等待数据库初始化完成
docker-compose logs -f postgres

# 启动完整服务
docker-compose up -d
```

## 🔧 方案二：手动SQL导入

### 1. 导出现有数据

如果您有现有的数据库，先导出数据：

```bash
# 导出完整数据库
pg_dump -h localhost -U postgres -d paymaster_saas > database_backup.sql

# 或者只导出数据（不包含表结构）
pg_dump -h localhost -U postgres -d paymaster_saas --data-only > data_only.sql

# 或者只导出特定表
pg_dump -h localhost -U postgres -d paymaster_saas -t admin_users -t enterprises > essential_data.sql
```

### 2. 在服务器上导入数据

```bash
# 方法1：通过docker exec导入
docker exec -i zk-saas-postgres psql -U postgres -d paymaster_saas < database_backup.sql

# 方法2：复制文件到容器内导入
docker cp database_backup.sql zk-saas-postgres:/tmp/
docker exec -it zk-saas-postgres psql -U postgres -d paymaster_saas -f /tmp/database_backup.sql

# 方法3：直接连接导入（如果端口映射开启）
psql -h localhost -p 5432 -U postgres -d paymaster_saas < database_backup.sql
```

## 📁 创建初始化脚本包

让我为您创建完整的初始化脚本：

### 1. 基础表结构脚本

```sql
-- 001-create-tables.sql
-- 创建基础表结构（从您的models生成）

-- 企业表
CREATE TABLE IF NOT EXISTS enterprises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    api_key VARCHAR(255) UNIQUE NOT NULL,
    api_secret VARCHAR(255) NOT NULL,
    webhook_url VARCHAR(500),
    webhook_events TEXT[],
    webhook_retry_count INTEGER DEFAULT 3,
    webhook_timeout INTEGER DEFAULT 30000,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
    system_public_key TEXT,
    system_private_key TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 管理员用户表
CREATE TABLE IF NOT EXISTS admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('super_admin', 'address_approver', 'read_only_admin')),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    login_count INTEGER DEFAULT 0,
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_by UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES admin_users(id)
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_enterprises_api_key ON enterprises (api_key);
CREATE INDEX IF NOT EXISTS idx_enterprises_status ON enterprises (status);
CREATE INDEX IF NOT EXISTS idx_admin_users_username ON admin_users (username);
CREATE INDEX IF NOT EXISTS idx_admin_users_email ON admin_users (email);
CREATE INDEX IF NOT EXISTS idx_admin_users_role ON admin_users (role);
CREATE INDEX IF NOT EXISTS idx_admin_users_status ON admin_users (status);
```

### 2. 管理员初始化数据

```sql
-- 003-admin-init.sql
-- 管理员账户初始化（使用您现有的数据）
INSERT INTO admin_users (id, username, password_hash, email, role, status, login_count, created_at, updated_at) VALUES
('2dcf0ce2-ddac-4848-8986-99144fa036aa', 'super_admin', '$2a$10$Z8Jqd58IyFn081aY.RXIRu9wo9Edu4VpJf1W8qx8BrF9RPYGpZJbi', 'admin@paymaster.com', 'super_admin', 'active', 0, '2025-09-06T03:47:41.849Z', '2025-09-06T03:47:41.851Z'),
('c639b039-f607-4ed7-be00-cd752aa6d9cd', 'address_approver', '$2a$10$r0Uj7oY1K5ZQmn1GBf1jPOYZhOrkyCIROGbmHeAkEr5JrTCMb1aVq', 'approver@paymaster.com', 'address_approver', 'active', 0, '2025-09-06T03:47:41.907Z', '2025-09-06T03:47:41.907Z'),
('1aecde14-3145-4918-9bb7-17c6c2c4204e', 'read_only_admin', '$2a$10$saLifDWvV3VxTeH.imHyx.Gi5VPisiIkFmP4FBN6fh9dbnpky96Oi', 'readonly@paymaster.com', 'read_only_admin', 'active', 0, '2025-09-06T03:47:41.963Z', '2025-09-06T03:47:41.963Z')
ON CONFLICT (id) DO NOTHING;

-- 设置创建者关系
UPDATE admin_users SET created_by = '2dcf0ce2-ddac-4848-8986-99144fa036aa' WHERE role != 'super_admin';
```

### 3. 测试企业数据

```sql
-- 004-seed-data.sql
-- 插入测试企业数据
INSERT INTO enterprises (
    id, name, api_key, api_secret, 
    webhook_events, webhook_retry_count, webhook_timeout, status
) VALUES (
    'c9f830ca-4d81-446f-8fb1-79c5a4abd537',
    '测试企业',
    'ak_e6cb101bb435dc6e3f209ad3d650afb176425175caaeaf70eb1cbd8ab9dff543',
    'test_secret_123456',
    ARRAY['deposit_received', 'withdrawal_completed', 'transfer_completed'],
    3,
    30000,
    'active'
) ON CONFLICT (api_key) DO NOTHING;
```

## 🔄 自动化部署脚本

创建一个自动化部署脚本：

```bash
#!/bin/bash
# deploy-with-database.sh

set -e

echo "🚀 开始部署ZK SaaS服务（包含数据库初始化）..."

# 1. 检查必需文件
if [ ! -f ".env" ]; then
    echo "❌ 缺少.env文件，请先配置环境变量"
    exit 1
fi

if [ ! -d "database-init" ]; then
    echo "❌ 缺少database-init目录，请先准备初始化脚本"
    exit 1
fi

# 2. 停止现有服务
echo "🛑 停止现有服务..."
docker-compose down

# 3. 拉取最新镜像
echo "📥 拉取最新镜像..."
docker pull ploto/zk-saas-api:zkpay

# 4. 启动数据库服务
echo "🗄️ 启动数据库服务..."
docker-compose up -d postgres redis

# 5. 等待数据库就绪
echo "⏳ 等待数据库初始化完成..."
sleep 30

# 6. 检查数据库连接
echo "🔍 检查数据库连接..."
docker-compose exec postgres pg_isready -U postgres -d paymaster_saas

# 7. 启动完整服务
echo "🚀 启动完整服务..."
docker-compose up -d

# 8. 验证服务
echo "✅ 验证服务状态..."
sleep 10
curl -f http://localhost:3000/api/health || echo "⚠️ 服务健康检查失败"

echo "🎉 部署完成！"
echo "📊 服务状态："
docker-compose ps
echo "📝 查看日志："
echo "  docker-compose logs -f saas-api"
```

## 📋 部署检查清单

### 部署前检查：
- [ ] 环境变量文件 `.env` 已配置
- [ ] 密钥文件 `keys/` 目录已准备
- [ ] 数据库初始化脚本 `database-init/` 已准备
- [ ] Docker镜像 `ploto/zk-saas-api:zkpay` 可访问

### 部署后验证：
- [ ] 数据库连接正常
- [ ] 管理员账户可登录
- [ ] API健康检查通过
- [ ] Wallet Factory地址已配置
- [ ] 企业合约配置正确
- [ ] 日志无错误信息

## 🔍 故障排查

### 数据库初始化失败
```bash
# 查看数据库日志
docker-compose logs postgres

# 手动连接数据库检查
docker-compose exec postgres psql -U postgres -d paymaster_saas -c "\dt"
```

### 服务启动失败
```bash
# 查看服务日志
docker-compose logs saas-api

# 检查环境变量
docker-compose exec saas-api env | grep DB_
```

### 数据导入验证
```bash
# 检查管理员账户
docker-compose exec postgres psql -U postgres -d paymaster_saas -c "SELECT username, role FROM admin_users;"

# 检查企业数据
docker-compose exec postgres psql -U postgres -d paymaster_saas -c "SELECT name, api_key FROM enterprises;"

# 检查Wallet Factory地址
docker-compose exec postgres psql -U postgres -d paymaster_saas -c "SELECT chain_id, contract_address FROM global_contracts WHERE contract_type='wallet_factory';"

# 检查企业合约配置
docker-compose exec postgres psql -U postgres -d paymaster_saas -c "SELECT enterprise_id, chain_id, wallet_factory FROM enterprise_contracts;"
```
