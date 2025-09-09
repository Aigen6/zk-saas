#!/bin/bash

# Blockscanner-NATS事件处理E2E测试运行脚本
# 
# 功能：
# 1. 检查必要的服务状态
# 2. 运行事件处理器测试
# 3. 运行事件-Webhook集成测试

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 日志函数
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# 检查服务状态
check_service() {
    local service_name=$1
    local check_command=$2
    local port=$3
    
    log_info "检查 $service_name 服务状态..."
    
    if eval $check_command > /dev/null 2>&1; then
        log_success "$service_name 服务运行正常"
        return 0
    else
        log_error "$service_name 服务未运行或不可访问"
        if [ ! -z "$port" ]; then
            log_info "尝试检查端口 $port..."
            if lsof -i :$port > /dev/null 2>&1; then
                log_warning "端口 $port 被占用，但服务检查失败"
            else
                log_error "端口 $port 未被占用"
            fi
        fi
        return 1
    fi
}

# 等待服务就绪
wait_for_service() {
    local service_name=$1
    local check_command=$2
    local max_attempts=30
    local attempt=1
    
    log_info "等待 $service_name 服务就绪..."
    
    while [ $attempt -le $max_attempts ]; do
        if eval $check_command > /dev/null 2>&1; then
            log_success "$service_name 服务已就绪"
            return 0
        fi
        
        log_info "等待 $service_name... ($attempt/$max_attempts)"
        sleep 2
        attempt=$((attempt + 1))
    done
    
    log_error "$service_name 服务在 $max_attempts 次尝试后仍未就绪"
    return 1
}

# 主函数
main() {
    echo "🚀 开始Blockscanner-NATS事件处理E2E测试"
    echo "=================================================="
    
    # 获取脚本目录
    SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    cd "$SCRIPT_DIR"
    
    # 检查必要文件
    log_info "检查测试文件..."
    if [ ! -f "blockscanner-event-processor-test.js" ]; then
        log_error "未找到 blockscanner-event-processor-test.js"
        exit 1
    fi
    
    if [ ! -f "event-webhook-integration-test.js" ]; then
        log_error "未找到 event-webhook-integration-test.js"
        exit 1
    fi
    
    if [ ! -f "../shared-enterprise-config.json" ]; then
        log_error "未找到 shared-enterprise-config.json"
        log_info "请先运行 ../2-b-side-e2e/2.4-b-side-tools/full-workflow-test.js 生成企业配置"
        exit 1
    fi
    
    log_success "所有测试文件检查完成"
    
    # 检查依赖的服务
    log_info "检查依赖服务状态..."
    
    # 检查NATS服务
    if ! check_service "NATS" "curl -f http://localhost:8222/varz" "4222"; then
        log_error "NATS服务未运行，请启动NATS服务"
        log_info "启动命令: nats-server -js"
        exit 1
    fi
    
    # 检查PostgreSQL数据库
    if ! check_service "PostgreSQL" "pg_isready -h localhost -p 5432" "5432"; then
        log_error "PostgreSQL数据库未运行，请启动数据库服务"
        exit 1
    fi
    
    # 检查SaaS服务
    if ! check_service "SaaS API" "curl -f http://localhost:3000/api/external/health" "3000"; then
        log_error "SaaS API服务未运行，请启动SaaS服务"
        log_info "启动命令: cd ../../saas && npm start"
        exit 1
    fi
    
    log_success "所有依赖服务检查完成"
    
    # 检查Node.js依赖
    log_info "检查Node.js依赖..."
    if [ ! -d "../node_modules" ]; then
        log_warning "未找到node_modules，尝试安装依赖..."
        cd ..
        npm install
        cd "$SCRIPT_DIR"
    fi
    
    # 运行测试
    echo ""
    echo "🧪 开始运行测试..."
    echo "=================================================="
    
    # 设置测试环境变量
    export NODE_ENV=test
    export DEBUG=false
    
    # 测试1: 事件处理器测试
    log_info "运行测试1: Blockscanner事件处理器测试"
    echo "--------------------------------------------------"
    if node blockscanner-event-processor-test.js; then
        log_success "事件处理器测试完成"
    else
        log_error "事件处理器测试失败"
        exit 1
    fi
    
    echo ""
    log_info "等待5秒后继续下一个测试..."
    sleep 5
    
    # 测试2: 事件-Webhook集成测试
    log_info "运行测试2: 事件-Webhook集成测试"
    echo "--------------------------------------------------"
    if node event-webhook-integration-test.js; then
        log_success "事件-Webhook集成测试完成"
    else
        log_error "事件-Webhook集成测试失败"
        exit 1
    fi
    
    # 测试完成
    echo ""
    echo "🎉 所有测试完成!"
    echo "=================================================="
    
    # 显示测试报告文件
    log_info "测试报告文件:"
    ls -la *-report-*.json 2>/dev/null || log_info "未找到测试报告文件"
    
    # 清理建议
    echo ""
    log_info "清理建议:"
    echo "  - 检查测试报告了解详细结果"
    echo "  - 如需重新测试，可以删除测试报告文件"
    echo "  - 测试数据已自动清理"
    
    log_success "Blockscanner-NATS事件处理E2E测试全部完成!"
}

# 信号处理
trap 'log_warning "测试被中断"; exit 1' INT TERM

# 执行主函数
main "$@"

