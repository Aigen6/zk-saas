#!/bin/bash
# deploy-production.sh
# ZK SaaS 生产环境部署脚本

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

echo "🚀 ZK SaaS 生产环境部署脚本"
echo "================================"

# 1. 环境检查
log_info "检查部署环境..."

# 检查Docker
if ! command -v docker &> /dev/null; then
    log_error "Docker未安装，请先安装Docker"
    echo "安装命令: curl -fsSL https://get.docker.com -o get-docker.sh && sudo sh get-docker.sh"
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    log_error "Docker Compose未安装，请先安装Docker Compose"
    echo "安装命令: sudo curl -L \"https://github.com/docker/compose/releases/latest/download/docker-compose-\$(uname -s)-\$(uname -m)\" -o /usr/local/bin/docker-compose"
    echo "         sudo chmod +x /usr/local/bin/docker-compose"
    exit 1
fi

log_success "Docker环境检查通过"

# 检查必需文件
REQUIRED_FILES=(
    "docker-compose.yml"
    "database-init"
    "keys"
    "deploy-with-database.sh"
    "verify-database.sh"
)

for file in "${REQUIRED_FILES[@]}"; do
    if [ ! -e "$file" ]; then
        log_error "缺少必需文件: $file"
        exit 1
    fi
done

log_success "部署文件检查通过"

# 2. 配置检查和提醒
log_warning "⚠️  重要：部署前配置检查"
echo ""
echo "请确认您已经修改了以下配置："
echo ""
echo "📝 在 docker-compose.yml 中："
echo "  1. JWT_SECRET - 修改为安全的随机字符串"
echo "  2. POSTGRES_PASSWORD - 修改数据库密码（两处保持一致）"
echo "  3. ETHEREUM_RPC_URL - 如果有API Key，替换demo"
echo ""
echo "🔐 生成安全密钥的方法："
echo "  JWT密钥: openssl rand -base64 32"
echo "  数据库密码: openssl rand -base64 16"
echo ""

# 检查是否使用了默认的不安全配置
if grep -q "zk-saas-jwt-secret-change-in-production" docker-compose.yml; then
    log_error "检测到默认的JWT_SECRET，这是不安全的！"
    echo "请修改 docker-compose.yml 中的 JWT_SECRET 为安全的随机字符串"
    echo "生成命令: openssl rand -base64 32"
    exit 1
fi

if grep -q "postgres123" docker-compose.yml; then
    log_warning "检测到默认的数据库密码，建议修改为更安全的密码"
fi

log_success "配置安全检查通过"

# 3. 端口检查
log_info "检查端口占用..."

PORTS=(3000 5432 6379 4222)
OCCUPIED_PORTS=()

for port in "${PORTS[@]}"; do
    if netstat -tlnp 2>/dev/null | grep -q ":$port "; then
        OCCUPIED_PORTS+=($port)
    fi
done

if [ ${#OCCUPIED_PORTS[@]} -gt 0 ]; then
    log_warning "以下端口被占用: ${OCCUPIED_PORTS[*]}"
    echo "如果这些是旧的ZK SaaS服务，可以先停止："
    echo "  docker-compose down"
    echo ""
    read -p "是否继续部署? (y/n): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "部署已取消"
        exit 0
    fi
fi

# 4. 磁盘空间检查
log_info "检查磁盘空间..."
AVAILABLE_SPACE=$(df . | tail -1 | awk '{print $4}')
REQUIRED_SPACE=2097152  # 2GB in KB

if [ "$AVAILABLE_SPACE" -lt "$REQUIRED_SPACE" ]; then
    log_warning "磁盘空间不足，建议至少有2GB可用空间"
    echo "当前可用: $(($AVAILABLE_SPACE / 1024))MB"
    echo "建议清理磁盘空间或选择其他目录"
fi

# 5. 最终确认
echo ""
log_info "📋 部署信息确认："
echo "  Docker镜像: ploto/zk-saas-api:zkpay"
echo "  数据库: PostgreSQL 15"
echo "  缓存: Redis 7"
echo "  消息队列: NATS 2.10"
echo "  API端口: 3000"
echo ""

read -p "确认开始部署? (y/n): " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "部署已取消"
    exit 0
fi

# 6. 执行部署
log_info "开始执行部署..."

# 设置部署开始时间
START_TIME=$(date +%s)

# 调用原有的部署脚本
if [ -f "deploy-with-database.sh" ]; then
    log_info "调用数据库部署脚本..."
    ./deploy-with-database.sh
else
    log_error "未找到 deploy-with-database.sh 脚本"
    exit 1
fi

# 7. 部署后验证
log_info "执行部署后验证..."

# 等待服务完全启动
sleep 10

# 验证API服务
if curl -f http://localhost:3000/api/health >/dev/null 2>&1; then
    log_success "✅ API服务验证通过"
else
    log_warning "⚠️ API服务可能未完全启动，请稍后再试"
fi

# 验证数据库
if [ -f "verify-database.sh" ]; then
    log_info "执行数据库验证..."
    ./verify-database.sh
fi

# 8. 部署完成总结
END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

echo ""
log_success "🎉 ZK SaaS 生产环境部署完成！"
echo ""
echo "📊 部署统计："
echo "  部署耗时: ${DURATION}秒"
echo "  部署时间: $(date)"
echo ""
echo "🌐 访问信息："
echo "  API服务: http://localhost:3000"
echo "  API文档: http://localhost:3000/api-docs"
echo "  健康检查: http://localhost:3000/api/health"
echo ""
echo "🔑 默认账户："
echo "  超级管理员: super_admin / admin123"
echo "  地址审批员: address_approver / approver123"
echo "  只读管理员: read_only_admin / readonly123"
echo ""
echo "🏢 测试企业："
echo "  企业ID: c9f830ca-4d81-446f-8fb1-79c5a4abd537"
echo "  API Key: ak_e6cb101bb435dc6e3f209ad3d650afb176425175caaeaf70eb1cbd8ab9dff543"
echo ""
echo "🏭 合约地址："
echo "  Wallet Factory: 0x664a65Ed150F3E67b8d1E06b523435700886A940"
echo "  支持链: BSC主网 (ChainId: 714)"
echo ""
echo "📝 管理命令："
echo "  查看服务状态: docker-compose ps"
echo "  查看API日志: docker-compose logs -f saas-api"
echo "  重启API服务: docker-compose restart saas-api"
echo "  停止所有服务: docker-compose down"
echo ""
echo "🔒 安全提醒："
echo "  1. 请及时修改默认管理员密码"
echo "  2. 配置防火墙限制API访问"
echo "  3. 定期备份数据库数据"
echo "  4. 监控服务运行状态"
echo ""
echo "✅ 部署完成，系统已准备就绪！"
