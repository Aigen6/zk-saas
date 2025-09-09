#!/bin/bash

# =============================================================================
# ZK SaaS Docker 服务管理脚本
# =============================================================================
# 
# 统一管理基础设施服务和应用服务的启停
# 支持分层部署和独立管理
#
# 使用方法：
#   ./docker-manager.sh [操作] [服务类型] [选项]
#   
# 示例：
#   ./docker-manager.sh start infrastructure    # 启动基础设施
#   ./docker-manager.sh start services         # 启动应用服务
#   ./docker-manager.sh start all              # 启动所有服务
#   ./docker-manager.sh status                 # 查看所有服务状态
#
# =============================================================================

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# 日志函数
log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warning() { echo -e "${YELLOW}[WARNING]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }
log_header() { echo -e "${CYAN}$1${NC}"; }

# 配置文件
INFRASTRUCTURE_COMPOSE="docker-compose.infrastructure.yml"
SERVICES_COMPOSE="docker-compose.services.yml"
ENV_FILE=".env"

# 显示帮助信息
show_help() {
    log_header "ZK SaaS Docker 服务管理脚本"
    echo ""
    echo "用法: $0 [操作] [服务类型] [选项]"
    echo ""
    echo "操作:"
    echo "  start        启动服务"
    echo "  stop         停止服务"
    echo "  restart      重启服务"
    echo "  status       查看服务状态"
    echo "  logs         查看服务日志"
    echo "  ps           查看容器列表"
    echo "  clean        清理服务和数据"
    echo "  health       健康检查"
    echo ""
    echo "服务类型:"
    echo "  infrastructure   基础设施服务 (PostgreSQL, Redis, NATS)"
    echo "  services         应用服务 (SaaS API, Scanner, ZKVM)"
    echo "  all              所有服务"
    echo ""
    echo "选项:"
    echo "  --profile=NAME   启动指定的profile服务"
    echo "  --build          重新构建镜像"
    echo "  --force          强制操作"
    echo "  --follow         跟踪日志输出"
    echo ""
    echo "示例:"
    echo "  $0 start infrastructure"
    echo "  $0 start services --profile=scanner"
    echo "  $0 restart all --build"
    echo "  $0 logs services --follow"
    echo "  $0 status"
}

# 检查Docker和Docker Compose
check_dependencies() {
    if ! command -v docker &> /dev/null; then
        log_error "Docker 未安装"
        exit 1
    fi
    
    if ! command -v docker-compose &> /dev/null; then
        log_error "Docker Compose 未安装"
        exit 1
    fi
}

# 检查配置文件
check_config_files() {
    if [ ! -f "$INFRASTRUCTURE_COMPOSE" ]; then
        log_error "基础设施配置文件不存在: $INFRASTRUCTURE_COMPOSE"
        exit 1
    fi
    
    if [ ! -f "$SERVICES_COMPOSE" ]; then
        log_error "应用服务配置文件不存在: $SERVICES_COMPOSE"
        exit 1
    fi
    
    if [ ! -f "$ENV_FILE" ]; then
        log_warning "环境变量文件不存在: $ENV_FILE"
        log_info "创建默认环境变量文件..."
        create_default_env
    fi
}

# 创建默认环境变量文件
create_default_env() {
    cat > "$ENV_FILE" << 'EOF'
# =============================================================================
# ZK SaaS Docker 环境变量配置
# =============================================================================

# 基础设施服务端口
POSTGRES_PORT=5432
REDIS_PORT=6379
NATS_CLIENT_PORT=4222
NATS_HTTP_PORT=8222
NATS_ROUTING_PORT=6222
PROMETHEUS_PORT=9090
GRAFANA_PORT=3001
HTTP_PORT=80
HTTPS_PORT=443

# 应用服务端口
SAAS_API_PORT=3000
ZKVM_PORT=8081
FRONTEND_PORT=3002

# 数据库配置
POSTGRES_DB=zk_saas_main
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres123

# Redis配置
REDIS_PASSWORD=

# 监控配置
GRAFANA_USER=admin
GRAFANA_PASSWORD=admin123

# 应用配置
NODE_ENV=production
LOG_LEVEL=info
JWT_SECRET=zk-saas-jwt-secret-change-in-production

# 区块链RPC配置
ETHEREUM_RPC_URL=https://eth-mainnet.g.alchemy.com/v2/demo
BSC_RPC_URL=https://bsc-dataseed.binance.org/
TRON_RPC_URL=https://api.trongrid.io

# 镜像配置
REGISTRY=
VERSION=latest

# 扫描器配置
SCAN_INTERVAL=10
BATCH_SIZE=100

# ZKVM配置
SP1_PROVER_URL=http://localhost:3001
PROOF_TIMEOUT=300
EOF
    
    log_success "已创建默认环境变量文件: $ENV_FILE"
    log_warning "请根据需要修改配置"
}

# 启动基础设施服务
start_infrastructure() {
    log_info "启动基础设施服务..."
    
    local options=""
    if [ "$BUILD" = "true" ]; then
        options="$options --build"
    fi
    
    if [ -n "$PROFILE" ]; then
        options="$options --profile $PROFILE"
    fi
    
    docker-compose -f "$INFRASTRUCTURE_COMPOSE" --env-file "$ENV_FILE" up -d $options
    
    log_success "基础设施服务启动完成"
    
    # 等待服务就绪
    wait_for_infrastructure
}

# 启动应用服务
start_services() {
    log_info "启动应用服务..."
    
    # 检查基础设施是否运行
    if ! check_infrastructure_running; then
        log_warning "基础设施服务未运行，先启动基础设施..."
        start_infrastructure
    fi
    
    local options=""
    if [ "$BUILD" = "true" ]; then
        options="$options --build"
    fi
    
    if [ -n "$PROFILE" ]; then
        options="$options --profile $PROFILE"
    fi
    
    docker-compose -f "$SERVICES_COMPOSE" --env-file "$ENV_FILE" up -d $options
    
    log_success "应用服务启动完成"
}

# 检查基础设施是否运行
check_infrastructure_running() {
    local postgres_running=$(docker ps --filter "name=zk-infrastructure-postgres" --filter "status=running" -q)
    local redis_running=$(docker ps --filter "name=zk-infrastructure-redis" --filter "status=running" -q)
    local nats_running=$(docker ps --filter "name=zk-infrastructure-nats" --filter "status=running" -q)
    
    if [ -n "$postgres_running" ] && [ -n "$redis_running" ] && [ -n "$nats_running" ]; then
        return 0
    else
        return 1
    fi
}

# 等待基础设施服务就绪
wait_for_infrastructure() {
    log_info "等待基础设施服务就绪..."
    
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        log_info "检查服务状态 (${attempt}/${max_attempts})..."
        
        # 检查PostgreSQL
        if docker exec zk-infrastructure-postgres pg_isready -U postgres > /dev/null 2>&1; then
            log_success "PostgreSQL 就绪"
        else
            log_warning "PostgreSQL 未就绪"
            sleep 5
            ((attempt++))
            continue
        fi
        
        # 检查Redis
        if docker exec zk-infrastructure-redis redis-cli ping > /dev/null 2>&1; then
            log_success "Redis 就绪"
        else
            log_warning "Redis 未就绪"
            sleep 5
            ((attempt++))
            continue
        fi
        
        # 检查NATS
        if curl -f -s http://localhost:8222/healthz > /dev/null 2>&1; then
            log_success "NATS 就绪"
            break
        else
            log_warning "NATS 未就绪"
            sleep 5
            ((attempt++))
        fi
    done
    
    if [ $attempt -gt $max_attempts ]; then
        log_error "基础设施服务启动超时"
        exit 1
    fi
    
    log_success "所有基础设施服务已就绪"
}

# 停止服务
stop_services() {
    local service_type="$1"
    
    case $service_type in
        infrastructure)
            log_info "停止基础设施服务..."
            docker-compose -f "$INFRASTRUCTURE_COMPOSE" --env-file "$ENV_FILE" down
            ;;
        services)
            log_info "停止应用服务..."
            docker-compose -f "$SERVICES_COMPOSE" --env-file "$ENV_FILE" down
            ;;
        all)
            log_info "停止所有服务..."
            docker-compose -f "$SERVICES_COMPOSE" --env-file "$ENV_FILE" down
            docker-compose -f "$INFRASTRUCTURE_COMPOSE" --env-file "$ENV_FILE" down
            ;;
        *)
            log_error "未知的服务类型: $service_type"
            exit 1
            ;;
    esac
    
    log_success "服务停止完成"
}

# 重启服务
restart_services() {
    local service_type="$1"
    
    log_info "重启服务: $service_type"
    stop_services "$service_type"
    sleep 3
    
    case $service_type in
        infrastructure)
            start_infrastructure
            ;;
        services)
            start_services
            ;;
        all)
            start_infrastructure
            start_services
            ;;
    esac
}

# 查看服务状态
show_status() {
    log_header "=== ZK SaaS 服务状态 ==="
    
    echo ""
    log_info "基础设施服务:"
    docker-compose -f "$INFRASTRUCTURE_COMPOSE" --env-file "$ENV_FILE" ps
    
    echo ""
    log_info "应用服务:"
    docker-compose -f "$SERVICES_COMPOSE" --env-file "$ENV_FILE" ps
    
    echo ""
    log_info "网络状态:"
    docker network ls | grep zk-
    
    echo ""
    log_info "数据卷状态:"
    docker volume ls | grep zk-
}

# 查看日志
show_logs() {
    local service_type="$1"
    local options=""
    
    if [ "$FOLLOW" = "true" ]; then
        options="$options -f"
    fi
    
    case $service_type in
        infrastructure)
            docker-compose -f "$INFRASTRUCTURE_COMPOSE" --env-file "$ENV_FILE" logs $options
            ;;
        services)
            docker-compose -f "$SERVICES_COMPOSE" --env-file "$ENV_FILE" logs $options
            ;;
        all)
            docker-compose -f "$INFRASTRUCTURE_COMPOSE" --env-file "$ENV_FILE" logs $options &
            docker-compose -f "$SERVICES_COMPOSE" --env-file "$ENV_FILE" logs $options &
            wait
            ;;
        *)
            log_error "未知的服务类型: $service_type"
            exit 1
            ;;
    esac
}

# 健康检查
health_check() {
    log_header "=== ZK SaaS 健康检查 ==="
    
    echo ""
    log_info "检查基础设施服务..."
    
    # PostgreSQL
    if docker exec zk-infrastructure-postgres pg_isready -U postgres > /dev/null 2>&1; then
        log_success "PostgreSQL: 健康"
    else
        log_error "PostgreSQL: 不健康"
    fi
    
    # Redis
    if docker exec zk-infrastructure-redis redis-cli ping > /dev/null 2>&1; then
        log_success "Redis: 健康"
    else
        log_error "Redis: 不健康"
    fi
    
    # NATS
    if curl -f -s http://localhost:8222/healthz > /dev/null 2>&1; then
        log_success "NATS: 健康"
    else
        log_error "NATS: 不健康"
    fi
    
    echo ""
    log_info "检查应用服务..."
    
    # SaaS API
    if curl -f -s http://localhost:3000/api/health > /dev/null 2>&1; then
        log_success "SaaS API: 健康"
    else
        log_warning "SaaS API: 不健康或未启动"
    fi
}

# 清理服务和数据
clean_all() {
    log_warning "这将删除所有容器、网络和数据卷，是否继续？(y/N)"
    read -r response
    
    if [[ "$response" =~ ^[Yy]$ ]]; then
        log_info "清理所有服务..."
        
        # 停止并删除容器
        docker-compose -f "$SERVICES_COMPOSE" --env-file "$ENV_FILE" down -v --remove-orphans || true
        docker-compose -f "$INFRASTRUCTURE_COMPOSE" --env-file "$ENV_FILE" down -v --remove-orphans || true
        
        # 删除网络
        docker network rm zk-infrastructure zk-services zk-external || true
        
        # 删除数据卷
        docker volume ls -q | grep zk- | xargs docker volume rm || true
        
        # 清理未使用的资源
        docker system prune -f
        
        log_success "清理完成"
    else
        log_info "取消清理操作"
    fi
}

# 解析命令行参数
parse_arguments() {
    OPERATION=""
    SERVICE_TYPE=""
    BUILD="false"
    FORCE="false"
    FOLLOW="false"
    PROFILE=""
    
    while [[ $# -gt 0 ]]; do
        case $1 in
            start|stop|restart|status|logs|ps|clean|health)
                OPERATION="$1"
                shift
                ;;
            infrastructure|services|all)
                SERVICE_TYPE="$1"
                shift
                ;;
            --build)
                BUILD="true"
                shift
                ;;
            --force)
                FORCE="true"
                shift
                ;;
            --follow)
                FOLLOW="true"
                shift
                ;;
            --profile=*)
                PROFILE="${1#*=}"
                shift
                ;;
            --help|-h)
                show_help
                exit 0
                ;;
            *)
                log_error "未知参数: $1"
                show_help
                exit 1
                ;;
        esac
    done
    
    # 设置默认值
    if [ -z "$OPERATION" ]; then
        OPERATION="status"
    fi
    
    if [ -z "$SERVICE_TYPE" ] && [ "$OPERATION" != "status" ] && [ "$OPERATION" != "health" ] && [ "$OPERATION" != "clean" ]; then
        SERVICE_TYPE="all"
    fi
}

# 主函数
main() {
    parse_arguments "$@"
    
    log_header "=== ZK SaaS Docker 服务管理 ==="
    log_info "操作: $OPERATION"
    if [ -n "$SERVICE_TYPE" ]; then
        log_info "服务类型: $SERVICE_TYPE"
    fi
    
    check_dependencies
    check_config_files
    
    case $OPERATION in
        start)
            case $SERVICE_TYPE in
                infrastructure)
                    start_infrastructure
                    ;;
                services)
                    start_services
                    ;;
                all)
                    start_infrastructure
                    start_services
                    ;;
            esac
            ;;
        stop)
            stop_services "$SERVICE_TYPE"
            ;;
        restart)
            restart_services "$SERVICE_TYPE"
            ;;
        status)
            show_status
            ;;
        logs)
            show_logs "$SERVICE_TYPE"
            ;;
        ps)
            show_status
            ;;
        health)
            health_check
            ;;
        clean)
            clean_all
            ;;
        *)
            log_error "未知操作: $OPERATION"
            show_help
            exit 1
            ;;
    esac
}

# 执行主函数
main "$@"
