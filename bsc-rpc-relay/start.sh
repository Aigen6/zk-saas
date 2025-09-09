#!/bin/bash

# BSC RPC中继节点启动脚本

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 日志函数
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

log_debug() {
    echo -e "${BLUE}[DEBUG]${NC} $1"
}

# 检查Node.js
check_node() {
    if ! command -v node &> /dev/null; then
        log_error "Node.js未安装，请先安装Node.js"
        exit 1
    fi
    
    local node_version=$(node -v | cut -d'v' -f2)
    log_info "Node.js版本: $node_version"
}

# 检查npm包
check_dependencies() {
    if [ ! -d "node_modules" ]; then
        log_warn "依赖包未安装，正在安装..."
        npm install
    fi
}

# 创建环境配置
setup_env() {
    if [ ! -f ".env" ]; then
        log_info "创建环境配置文件..."
        cp env.example .env
        log_warn "请编辑 .env 文件配置你的设置"
    fi
}

# 创建必要的目录
create_directories() {
    mkdir -p logs
    mkdir -p config
    log_info "创建必要的目录完成"
}

# 检查端口是否被占用
check_port() {
    local port=${1:-8545}
    
    if lsof -i :$port &> /dev/null; then
        log_warn "端口 $port 已被占用"
        
        # 询问是否杀死占用进程
        read -p "是否杀死占用端口的进程? (y/N): " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            local pid=$(lsof -ti :$port)
            if [ ! -z "$pid" ]; then
                kill -9 $pid
                log_info "已杀死进程 $pid"
                sleep 2
            fi
        else
            log_error "请先释放端口 $port 或修改配置中的端口号"
            exit 1
        fi
    fi
}

# 启动服务
start_service() {
    local mode=${1:-production}
    
    log_info "启动BSC RPC中继节点..."
    log_info "模式: $mode"
    
    if [ "$mode" = "dev" ]; then
        # 开发模式 - 使用nodemon
        if command -v nodemon &> /dev/null; then
            nodemon server.js
        else
            log_warn "nodemon未安装，使用普通模式启动"
            node server.js
        fi
    else
        # 生产模式
        node server.js
    fi
}

# 测试服务
test_service() {
    local url=${1:-http://localhost:8545}
    
    log_info "等待服务启动..."
    sleep 3
    
    log_info "开始测试服务..."
    node test.js $url
}

# 显示帮助信息
show_help() {
    echo "BSC RPC中继节点启动脚本"
    echo ""
    echo "用法:"
    echo "  $0 [命令] [选项]"
    echo ""
    echo "命令:"
    echo "  start     启动服务 (默认)"
    echo "  dev       开发模式启动"
    echo "  test      测试服务"
    echo "  stop      停止服务"
    echo "  restart   重启服务"
    echo "  status    查看状态"
    echo "  logs      查看日志"
    echo "  help      显示帮助"
    echo ""
    echo "示例:"
    echo "  $0 start          # 启动服务"
    echo "  $0 dev            # 开发模式启动"
    echo "  $0 test           # 测试服务"
    echo "  $0 restart        # 重启服务"
}

# 停止服务
stop_service() {
    local port=${PORT:-8545}
    
    log_info "停止BSC RPC中继节点..."
    
    local pid=$(lsof -ti :$port 2>/dev/null)
    if [ ! -z "$pid" ]; then
        kill -TERM $pid
        sleep 2
        
        # 检查是否还在运行
        if kill -0 $pid 2>/dev/null; then
            log_warn "进程未正常关闭，强制杀死..."
            kill -9 $pid
        fi
        
        log_info "服务已停止"
    else
        log_warn "未找到运行中的服务"
    fi
}

# 重启服务
restart_service() {
    stop_service
    sleep 2
    start_service
}

# 查看状态
show_status() {
    local port=${PORT:-8545}
    local url="http://localhost:$port"
    
    log_info "检查服务状态..."
    
    if lsof -i :$port &> /dev/null; then
        log_info "服务正在运行，端口: $port"
        
        # 尝试访问健康检查端点
        if command -v curl &> /dev/null; then
            local health=$(curl -s "$url/health" 2>/dev/null)
            if [ $? -eq 0 ]; then
                log_info "健康检查: 通过"
                echo "$health" | jq . 2>/dev/null || echo "$health"
            else
                log_warn "健康检查: 失败"
            fi
        fi
    else
        log_warn "服务未运行"
    fi
}

# 查看日志
show_logs() {
    local log_type=${1:-combined}
    local log_file="logs/${log_type}.log"
    
    if [ -f "$log_file" ]; then
        log_info "显示日志: $log_file"
        tail -f "$log_file"
    else
        log_warn "日志文件不存在: $log_file"
        log_info "可用的日志文件:"
        ls -la logs/ 2>/dev/null || log_warn "logs目录不存在"
    fi
}

# 主函数
main() {
    local command=${1:-start}
    
    case $command in
        "start")
            check_node
            check_dependencies
            setup_env
            create_directories
            source .env 2>/dev/null || true
            check_port ${PORT:-8545}
            start_service production
            ;;
        "dev")
            check_node
            check_dependencies
            setup_env
            create_directories
            source .env 2>/dev/null || true
            check_port ${PORT:-8545}
            start_service dev
            ;;
        "test")
            test_service ${2:-http://localhost:8545}
            ;;
        "stop")
            source .env 2>/dev/null || true
            stop_service
            ;;
        "restart")
            source .env 2>/dev/null || true
            restart_service
            ;;
        "status")
            source .env 2>/dev/null || true
            show_status
            ;;
        "logs")
            show_logs ${2:-combined}
            ;;
        "help"|"-h"|"--help")
            show_help
            ;;
        *)
            log_error "未知命令: $command"
            show_help
            exit 1
            ;;
    esac
}

# 运行主函数
main "$@"
