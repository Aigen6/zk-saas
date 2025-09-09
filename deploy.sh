#!/bin/bash

# =============================================================================
# ZK SaaS 快速部署脚本
# =============================================================================
# 
# 功能：
# 1. 一键构建和部署ZK SaaS服务
# 2. 支持开发、测试、生产环境
# 3. 自动初始化数据库和配置
# 4. 健康检查和状态监控
#
# 使用方法：
#   ./deploy.sh [环境] [操作]
#   
# 示例：
#   ./deploy.sh dev start          # 启动开发环境
#   ./deploy.sh prod deploy        # 部署生产环境
#   ./deploy.sh test restart       # 重启测试环境
#
# =============================================================================

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# 日志函数
log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warning() { echo -e "${YELLOW}[WARNING]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# 默认参数
ENVIRONMENT=${1:-dev}
ACTION=${2:-start}

# 显示帮助
show_help() {
    echo "ZK SaaS 快速部署脚本"
    echo ""
    echo "用法: $0 [环境] [操作]"
    echo ""
    echo "环境:"
    echo "  dev      开发环境 (默认)"
    echo "  test     测试环境"
    echo "  prod     生产环境"
    echo ""
    echo "操作:"
    echo "  start    启动服务 (默认)"
    echo "  stop     停止服务"
    echo "  restart  重启服务"
    echo "  deploy   完整部署（构建+启动）"
    echo "  status   查看服务状态"
    echo "  logs     查看服务日志"
    echo "  clean    清理服务和数据"
    echo ""
    echo "示例:"
    echo "  $0 dev start"
    echo "  $0 prod deploy"
    echo "  $0 test logs"
}

# 检查Docker和Docker Compose
check_dependencies() {
    log_info "检查部署依赖..."
    
    if ! command -v docker &> /dev/null; then
        log_error "Docker 未安装"
        exit 1
    fi
    
    if ! command -v docker-compose &> /dev/null; then
        log_error "Docker Compose 未安装"
        exit 1
    fi
    
    log_success "依赖检查完成"
}

# 获取Docker Compose文件
get_compose_file() {
    case $ENVIRONMENT in
        prod)
            echo "docker-compose.prod.yml"
            ;;
        *)
            echo "docker-compose.yml"
            ;;
    esac
}

# 构建镜像
build_image() {
    log_info "构建Docker镜像..."
    
    if [ -f "./build-docker.sh" ]; then
        chmod +x ./build-docker.sh
        ./build-docker.sh $ENVIRONMENT latest
    else
        log_error "构建脚本不存在"
        exit 1
    fi
    
    log_success "镜像构建完成"
}

# 初始化环境
init_environment() {
    log_info "初始化 $ENVIRONMENT 环境..."
    
    # 创建必要的目录
    mkdir -p logs keys data backups
    
    # 创建环境变量文件
    if [ ! -f ".env" ]; then
        log_info "创建环境变量文件..."
        cp saas/env.example .env
        log_warning "请编辑 .env 文件配置必要的环境变量"
    fi
    
    # 生产环境特殊处理
    if [ "$ENVIRONMENT" = "prod" ]; then
        init_production_secrets
    fi
    
    log_success "环境初始化完成"
}

# 初始化生产环境密钥
init_production_secrets() {
    log_info "初始化生产环境密钥..."
    
    mkdir -p secrets
    
    # 检查密钥文件
    SECRETS=(
        "postgres_password.txt"
        "redis_password.txt"
        "jwt_secret.txt"
        "system_private_key.pem"
        "system_public_key.pem"
        "admin_public_key.pem"
        "deployer_eth_private_key.txt"
        "deployer_bsc_private_key.txt"
        "operator_eth_private_key.txt"
        "operator_bsc_private_key.txt"
        "grafana_password.txt"
    )
    
    for secret in "${SECRETS[@]}"; do
        if [ ! -f "secrets/$secret" ]; then
            log_warning "缺少密钥文件: secrets/$secret"
            
            # 生成示例文件
            case $secret in
                *password*.txt|jwt_secret.txt)
                    openssl rand -base64 32 > "secrets/$secret"
                    ;;
                *.pem)
                    log_warning "请手动创建密钥文件: secrets/$secret"
                    ;;
                *private_key*.txt)
                    log_warning "请手动创建私钥文件: secrets/$secret"
                    ;;
            esac
        fi
    done
    
    log_success "生产环境密钥检查完成"
}

# 启动服务
start_services() {
    local compose_file=$(get_compose_file)
    
    log_info "启动 $ENVIRONMENT 环境服务..."
    log_info "使用配置文件: $compose_file"
    
    # 启动服务
    if [ "$ENVIRONMENT" = "prod" ]; then
        docker-compose -f $compose_file up -d
    else
        docker-compose -f $compose_file up -d
    fi
    
    # 等待服务启动
    log_info "等待服务启动..."
    sleep 10
    
    # 检查服务状态
    check_services_health
    
    log_success "$ENVIRONMENT 环境服务启动完成"
}

# 停止服务
stop_services() {
    local compose_file=$(get_compose_file)
    
    log_info "停止 $ENVIRONMENT 环境服务..."
    
    docker-compose -f $compose_file down
    
    log_success "服务停止完成"
}

# 重启服务
restart_services() {
    log_info "重启 $ENVIRONMENT 环境服务..."
    
    stop_services
    sleep 5
    start_services
    
    log_success "服务重启完成"
}

# 检查服务健康状态
check_services_health() {
    local compose_file=$(get_compose_file)
    
    log_info "检查服务健康状态..."
    
    # 等待服务完全启动
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        log_info "健康检查 (${attempt}/${max_attempts})..."
        
        # 检查API服务
        if curl -f -s http://localhost:3000/api/health > /dev/null 2>&1; then
            log_success "API服务健康检查通过"
            break
        fi
        
        if [ $attempt -eq $max_attempts ]; then
            log_error "服务启动超时，请检查日志"
            show_logs
            exit 1
        fi
        
        sleep 10
        ((attempt++))
    done
    
    # 显示服务状态
    docker-compose -f $compose_file ps
}

# 查看服务状态
show_status() {
    local compose_file=$(get_compose_file)
    
    log_info "$ENVIRONMENT 环境服务状态:"
    docker-compose -f $compose_file ps
    
    echo ""
    log_info "Docker镜像:"
    docker images zkpay/zk-saas-api --format "table {{.Repository}}:{{.Tag}}\t{{.Size}}\t{{.CreatedAt}}"
    
    echo ""
    log_info "系统资源使用:"
    docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.NetIO}}"
}

# 查看日志
show_logs() {
    local compose_file=$(get_compose_file)
    local service=${3:-saas-api}
    
    log_info "查看 $service 服务日志..."
    docker-compose -f $compose_file logs -f --tail=100 $service
}

# 清理服务和数据
clean_all() {
    local compose_file=$(get_compose_file)
    
    log_warning "这将删除所有服务、镜像和数据，是否继续？(y/N)"
    read -r response
    
    if [[ "$response" =~ ^[Yy]$ ]]; then
        log_info "清理 $ENVIRONMENT 环境..."
        
        # 停止并删除容器
        docker-compose -f $compose_file down -v --remove-orphans
        
        # 删除镜像
        docker rmi zkpay/zk-saas-api:latest || true
        
        # 清理未使用的资源
        docker system prune -f
        
        log_success "清理完成"
    else
        log_info "取消清理操作"
    fi
}

# 完整部署
full_deploy() {
    log_info "开始完整部署 $ENVIRONMENT 环境..."
    
    check_dependencies
    init_environment
    build_image
    start_services
    
    log_success "完整部署完成"
    
    # 显示访问信息
    show_access_info
}

# 显示访问信息
show_access_info() {
    echo ""
    log_success "=== 部署完成 ==="
    echo "API服务地址: http://localhost:3000"
    echo "API文档: http://localhost:3000/api/docs"
    echo "健康检查: http://localhost:3000/api/health"
    
    if [ "$ENVIRONMENT" = "prod" ]; then
        echo "监控面板: http://localhost:3001 (Grafana)"
        echo "指标收集: http://localhost:9090 (Prometheus)"
    fi
    
    echo ""
    echo "常用命令:"
    echo "  查看状态: $0 $ENVIRONMENT status"
    echo "  查看日志: $0 $ENVIRONMENT logs"
    echo "  重启服务: $0 $ENVIRONMENT restart"
    echo "  停止服务: $0 $ENVIRONMENT stop"
    echo "==================="
}

# 主函数
main() {
    case $1 in
        --help|-h)
            show_help
            exit 0
            ;;
    esac
    
    log_info "=== ZK SaaS 部署脚本 ==="
    log_info "环境: $ENVIRONMENT"
    log_info "操作: $ACTION"
    
    case $ACTION in
        start)
            check_dependencies
            init_environment
            start_services
            show_access_info
            ;;
        stop)
            stop_services
            ;;
        restart)
            restart_services
            show_access_info
            ;;
        deploy)
            full_deploy
            ;;
        status)
            show_status
            ;;
        logs)
            show_logs
            ;;
        clean)
            clean_all
            ;;
        *)
            log_error "未知操作: $ACTION"
            show_help
            exit 1
            ;;
    esac
}

# 执行主函数
main "$@"
