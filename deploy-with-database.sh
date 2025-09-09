#!/bin/bash
# deploy-with-database.sh
# ZK SaaS 完整部署脚本（包含数据库初始化）

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 日志函数
log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warning() { echo -e "${YELLOW}[WARNING]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

echo "🚀 开始部署ZK SaaS服务（包含数据库初始化）..."

# 1. 检查必需文件
log_info "检查必需文件..."

if [ ! -f ".env" ]; then
    log_error "缺少.env文件，请先配置环境变量"
    log_info "可以从 saas/env.example 复制并修改"
    exit 1
fi

if [ ! -d "database-init" ]; then
    log_error "缺少database-init目录，请先准备初始化脚本"
    exit 1
fi

if [ ! -d "saas/keys" ]; then
    log_error "缺少saas/keys目录，请先生成RSA密钥"
    log_info "运行: mkdir -p saas/keys && cd saas/keys"
    log_info "      openssl genrsa -out system_private_key.pem 2048"
    log_info "      openssl rsa -in system_private_key.pem -pubout -out system_public_key.pem"
    exit 1
fi

log_success "所有必需文件检查通过"

# 2. 检查Docker
log_info "检查Docker环境..."
if ! docker info >/dev/null 2>&1; then
    log_error "Docker未运行，请启动Docker"
    exit 1
fi

if ! docker-compose --version >/dev/null 2>&1; then
    log_error "docker-compose未安装"
    exit 1
fi

log_success "Docker环境检查通过"

# 3. 停止现有服务
log_info "停止现有服务..."
docker-compose down --remove-orphans || true

# 4. 拉取最新镜像
log_info "拉取最新镜像..."
docker pull ploto/zk-saas-api:zkpay
docker pull postgres:15-alpine
docker pull redis:7-alpine

# 5. 清理旧数据（可选，谨慎使用）
if [ "$1" = "--clean" ]; then
    log_warning "清理旧数据库数据..."
    docker volume rm zk-saas-postgres-data || true
    docker volume rm zk-saas-redis-data || true
fi

# 6. 启动数据库服务
log_info "启动数据库服务..."
docker-compose up -d postgres redis

# 7. 等待数据库就绪
log_info "等待数据库初始化完成..."
for i in {1..60}; do
    if docker-compose exec -T postgres pg_isready -U postgres -d paymaster_saas >/dev/null 2>&1; then
        log_success "数据库已就绪"
        break
    fi
    if [ $i -eq 60 ]; then
        log_error "数据库启动超时"
        docker-compose logs postgres
        exit 1
    fi
    echo -n "."
    sleep 2
done

# 8. 验证数据库初始化
log_info "验证数据库初始化..."
ADMIN_COUNT=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT COUNT(*) FROM admin_users;" 2>/dev/null | tr -d ' \n' || echo "0")
ENTERPRISE_COUNT=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT COUNT(*) FROM enterprises;" 2>/dev/null | tr -d ' \n' || echo "0")
FACTORY_COUNT=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT COUNT(*) FROM global_contracts WHERE contract_type='wallet_factory' AND status='active';" 2>/dev/null | tr -d ' \n' || echo "0")
FACTORY_ADDRESS=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT contract_address FROM global_contracts WHERE contract_type='wallet_factory' AND status='active' LIMIT 1;" 2>/dev/null | tr -d ' \n' || echo "未配置")

log_info "数据库统计："
log_info "  管理员账户: $ADMIN_COUNT"
log_info "  企业账户: $ENTERPRISE_COUNT"
log_info "  Wallet Factory: $FACTORY_COUNT 个"
log_info "  Factory地址: $FACTORY_ADDRESS"

if [ "$ADMIN_COUNT" -eq "0" ]; then
    log_warning "未检测到管理员账户，数据库可能未正确初始化"
fi

# 9. 启动完整服务
log_info "启动完整服务..."
docker-compose up -d

# 10. 等待服务就绪
log_info "等待API服务就绪..."
for i in {1..30}; do
    if curl -f http://localhost:3000/api/health >/dev/null 2>&1; then
        log_success "API服务已就绪"
        break
    fi
    if [ $i -eq 30 ]; then
        log_warning "API服务启动可能有问题，请检查日志"
        break
    fi
    echo -n "."
    sleep 2
done

# 11. 验证服务
log_info "验证服务状态..."
echo ""
log_info "📊 服务状态："
docker-compose ps

echo ""
log_info "🔍 健康检查："
if curl -f http://localhost:3000/api/health >/dev/null 2>&1; then
    log_success "✅ API健康检查通过"
else
    log_warning "⚠️ API健康检查失败"
fi

if curl -f http://localhost:3000/api/info >/dev/null 2>&1; then
    log_success "✅ API信息接口正常"
else
    log_warning "⚠️ API信息接口异常"
fi

# 12. 显示访问信息
echo ""
log_success "🎉 部署完成！"
echo ""
log_info "📋 访问信息："
log_info "  API服务: http://localhost:3000"
log_info "  API文档: http://localhost:3000/api-docs"
log_info "  健康检查: http://localhost:3000/api/health"
log_info "  服务信息: http://localhost:3000/api/info"
echo ""
log_info "🔑 管理员账户："
log_info "  超级管理员: super_admin / admin123"
log_info "  地址审批员: address_approver / approver123"
log_info "  只读管理员: read_only_admin / readonly123"
echo ""
log_info "🏢 测试企业："
log_info "  企业ID: c9f830ca-4d81-446f-8fb1-79c5a4abd537"
log_info "  API Key: ak_e6cb101bb435dc6e3f209ad3d650afb176425175caaeaf70eb1cbd8ab9dff543"
echo ""
log_info "🏭 合约地址："
log_info "  Wallet Factory: 0x664a65Ed150F3E67b8d1E06b523435700886A940"
log_info "  支持链: BSC主网 (ChainId: 714)"
echo ""
log_info "📝 常用命令："
log_info "  查看日志: docker-compose logs -f saas-api"
log_info "  重启服务: docker-compose restart saas-api"
log_info "  停止服务: docker-compose down"
log_info "  查看状态: docker-compose ps"
echo ""
log_info "🔧 故障排查："
log_info "  如果服务无法访问，请检查："
log_info "  1. 端口是否被占用: netstat -tlnp | grep 3000"
log_info "  2. 防火墙设置: sudo ufw status"
log_info "  3. 服务日志: docker-compose logs saas-api"
log_info "  4. 数据库连接: docker-compose logs postgres"
