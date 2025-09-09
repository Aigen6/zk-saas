#!/bin/bash
# verify-database.sh
# 验证数据库初始化是否正确

set -e

# 颜色定义
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warning() { echo -e "${YELLOW}[WARNING]${NC} $1"; }

echo "🔍 验证ZK SaaS数据库初始化..."

# 检查数据库连接
if ! docker-compose exec -T postgres pg_isready -U postgres -d paymaster_saas >/dev/null 2>&1; then
    echo "❌ 数据库连接失败，请先启动数据库服务"
    exit 1
fi

log_success "✅ 数据库连接正常"

# 验证表结构
echo ""
log_info "📋 验证表结构..."

TABLES=(
    "enterprises"
    "admin_users" 
    "user_wallets"
    "transfers"
    "secure_address_configs"
    "transfer_verification_records"
    "global_contracts"
    "enterprise_contracts"
)

for table in "${TABLES[@]}"; do
    if docker-compose exec -T postgres psql -U postgres -d paymaster_saas -c "\d $table" >/dev/null 2>&1; then
        log_success "  ✅ $table"
    else
        log_warning "  ⚠️ $table 不存在"
    fi
done

# 验证数据
echo ""
log_info "📊 验证初始化数据..."

# 管理员账户
ADMIN_COUNT=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT COUNT(*) FROM admin_users;" 2>/dev/null | tr -d ' \n')
log_info "  管理员账户: $ADMIN_COUNT 个"

if [ "$ADMIN_COUNT" -gt "0" ]; then
    log_info "  管理员列表:"
    docker-compose exec -T postgres psql -U postgres -d paymaster_saas -c "SELECT username, role, status FROM admin_users;" | while read line; do
        log_info "    $line"
    done
fi

# 企业账户
ENTERPRISE_COUNT=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT COUNT(*) FROM enterprises;" 2>/dev/null | tr -d ' \n')
log_info "  企业账户: $ENTERPRISE_COUNT 个"

if [ "$ENTERPRISE_COUNT" -gt "0" ]; then
    log_info "  企业列表:"
    docker-compose exec -T postgres psql -U postgres -d paymaster_saas -c "SELECT name, api_key, status FROM enterprises;" | while read line; do
        log_info "    $line"
    done
fi

# 用户钱包
WALLET_COUNT=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT COUNT(*) FROM user_wallets;" 2>/dev/null | tr -d ' \n')
log_info "  用户钱包: $WALLET_COUNT 个"

# 全局合约
GLOBAL_CONTRACT_COUNT=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT COUNT(*) FROM global_contracts;" 2>/dev/null | tr -d ' \n')
log_info "  全局合约: $GLOBAL_CONTRACT_COUNT 个"

if [ "$GLOBAL_CONTRACT_COUNT" -gt "0" ]; then
    log_info "  合约地址列表:"
    docker-compose exec -T postgres psql -U postgres -d paymaster_saas -c "SELECT chain_id, contract_type, contract_address, status FROM global_contracts;" | while read line; do
        log_info "    $line"
    done
fi

# Wallet Factory验证
FACTORY_COUNT=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT COUNT(*) FROM global_contracts WHERE contract_type='wallet_factory' AND status='active';" 2>/dev/null | tr -d ' \n')
log_info "  活跃的Wallet Factory: $FACTORY_COUNT 个"

if [ "$FACTORY_COUNT" -gt "0" ]; then
    FACTORY_ADDRESS=$(docker-compose exec -T postgres psql -U postgres -d paymaster_saas -t -c "SELECT contract_address FROM global_contracts WHERE contract_type='wallet_factory' AND status='active' LIMIT 1;" 2>/dev/null | tr -d ' \n')
    log_success "  ✅ Wallet Factory地址: $FACTORY_ADDRESS"
else
    log_warning "  ⚠️ 未找到活跃的Wallet Factory"
fi

# 验证视图
echo ""
log_info "📈 验证统计视图..."

VIEWS=(
    "enterprise_stats"
    "daily_transfer_stats"
    "secure_address_config_stats"
    "transfer_verification_stats"
    "contract_addresses_view"
    "enterprise_contract_configs"
)

for view in "${VIEWS[@]}"; do
    if docker-compose exec -T postgres psql -U postgres -d paymaster_saas -c "SELECT COUNT(*) FROM $view;" >/dev/null 2>&1; then
        log_success "  ✅ $view"
    else
        log_warning "  ⚠️ $view 不可用"
    fi
done

# 验证索引
echo ""
log_info "🔍 验证关键索引..."

KEY_INDEXES=(
    "idx_enterprises_api_key"
    "idx_admin_users_username"
    "idx_user_wallets_address"
    "idx_global_contracts_unique_active"
    "idx_enterprise_contracts_unique"
)

for index in "${KEY_INDEXES[@]}"; do
    if docker-compose exec -T postgres psql -U postgres -d paymaster_saas -c "SELECT indexname FROM pg_indexes WHERE indexname='$index';" | grep -q "$index"; then
        log_success "  ✅ $index"
    else
        log_warning "  ⚠️ $index 不存在"
    fi
done

echo ""
log_success "🎉 数据库验证完成！"

# 显示快速测试命令
echo ""
log_info "🧪 快速测试命令："
log_info "  测试API健康检查: curl http://localhost:3000/api/health"
log_info "  查看企业信息: curl http://localhost:3000/api/info"
log_info "  连接数据库: docker-compose exec postgres psql -U postgres -d paymaster_saas"
