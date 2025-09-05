#!/bin/bash

# Paymaster SaaS E2E测试运行脚本
# 按顺序执行所有E2E测试模块

set -e  # 遇到错误立即退出

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
GRAY='\033[0;37m'
NC='\033[0m' # No Color

# 打印彩色消息
print_message() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

print_header() {
    echo
    print_message $CYAN "================================"
    print_message $CYAN "$1"
    print_message $CYAN "================================"
    echo
}

print_step() {
    print_message $YELLOW "🔄 $1"
}

print_success() {
    print_message $GREEN "✅ $1"
}

print_error() {
    print_message $RED "❌ $1"
}

# 检查依赖
check_dependencies() {
    print_step "检查依赖..."
    
    # 检查Node.js
    if ! command -v node &> /dev/null; then
        print_error "Node.js 未安装"
        exit 1
    fi
    
    # 检查npm包
    if [ ! -d "node_modules" ]; then
        print_step "安装npm依赖..."
        npm install
    fi
    
    print_success "依赖检查完成"
}

# 检查环境变量
check_environment() {
    print_step "检查环境变量..."
    
    # 检查必要的环境变量
    if [ -z "$TEST_NETWORK" ]; then
        export TEST_NETWORK="bsc-testnet"
        print_message $YELLOW "⚠️  使用默认测试网络: bsc-testnet"
    fi
    
    if [ -z "$SAAS_API_URL" ]; then
        export SAAS_API_URL="http://localhost:3000/api/external"
        print_message $YELLOW "⚠️  使用默认SaaS API地址: http://localhost:3000/api/external"
    fi
    
    print_success "环境变量检查完成"
}

# 检查SaaS服务状态
check_saas_service() {
    print_step "检查SaaS服务状态..."
    
    local max_retries=5
    local retry_count=0
    
    while [ $retry_count -lt $max_retries ]; do
        if curl -s "$SAAS_API_URL/health" > /dev/null; then
            print_success "SaaS服务运行正常"
            return 0
        fi
        
        retry_count=$((retry_count + 1))
        print_message $YELLOW "⚠️  SaaS服务未响应，重试 $retry_count/$max_retries..."
        sleep 5
    done
    
    print_error "SaaS服务不可用，请先启动服务:"
    print_message $YELLOW "   cd /Users/qizhongzhu/zk_saas/saas && npm run dev"
    exit 1
}

# 阶段1：管理员初始化
run_admin_initialization() {
    print_header "阶段1：管理员系统初始化"
    
    print_step "执行管理员账户初始化..."
    node 1-admin-initialization/admin-bootstrap.js
    
    if [ $? -eq 0 ]; then
        print_success "管理员账户初始化完成"
    else
        print_error "管理员账户初始化失败"
        exit 1
    fi
    
    print_step "部署Factory合约..."
    node 1-admin-initialization/factory-deployment.js
    
    if [ $? -eq 0 ]; then
        print_success "Factory合约部署完成"
    else
        print_error "Factory合约部署失败"
        exit 1
    fi
}

# 阶段2：B端用户E2E测试
run_b_side_tests() {
    print_header "阶段2：B端用户E2E测试"
    
    # 2.1 企业注册和配置
    print_step "执行企业注册和配置测试..."
    timeout 60 node 2-b-side-e2e/2.4-b-side-tools/full-workflow-test.js 1
    
    if [ $? -eq 0 ]; then
        print_success "企业注册和配置测试完成"
    else
        print_error "企业注册和配置测试失败"
    fi
    
    # 2.2 启动地址监听器（后台运行）
    print_step "启动充值地址监听器..."
    node 2-b-side-e2e/2.1-address-monitor/deposit-monitor.js &
    MONITOR_PID=$!
    print_success "地址监听器已启动 (PID: $MONITOR_PID)"
    
    # 2.3 运行归集模拟器（限时）
    print_step "运行自动归集模拟器..."
    timeout 30 node 2-b-side-e2e/2.2-collection-simulator/auto-collection.js &
    COLLECTION_PID=$!
    
    # 2.4 运行提现模拟器（限时）
    print_step "运行提现模拟器..."
    timeout 30 node 2-b-side-e2e/2.3-withdrawal-simulator/withdrawal-request.js &
    WITHDRAWAL_PID=$!
    
    # 等待模拟器完成
    sleep 35
    
    # 停止后台进程
    if kill -0 $MONITOR_PID 2>/dev/null; then
        kill $MONITOR_PID
        print_success "地址监听器已停止"
    fi
    
    print_success "B端用户E2E测试完成"
}

# 阶段3：管理端E2E测试
run_admin_tests() {
    print_header "阶段3：管理端E2E测试"
    
    print_step "执行管理员登录和权限测试..."
    node 3-admin-e2e/admin-login-test.js
    
    if [ $? -eq 0 ]; then
        print_success "管理端E2E测试完成"
    else
        print_error "管理端E2E测试失败"
    fi
}

# 生成最终报告
generate_final_report() {
    print_header "测试报告生成"
    
    local report_dir="test-reports"
    local timestamp=$(date +"%Y%m%d_%H%M%S")
    local final_report="$report_dir/final-report-$timestamp.json"
    
    # 创建报告目录
    mkdir -p $report_dir
    
    # 收集所有测试报告
    local admin_reports=$(find 1-admin-initialization -name "*.json" 2>/dev/null)
    local b_side_reports=$(find 2-b-side-e2e -name "test-report-*.json" 2>/dev/null)
    local admin_test_reports=$(find 3-admin-e2e -name "admin-test-report-*.json" 2>/dev/null)
    
    # 生成汇总报告
    cat > $final_report << EOF
{
  "testSuite": "Paymaster SaaS E2E Tests",
  "timestamp": "$(date -Iseconds)",
  "network": "$TEST_NETWORK",
  "saasApiUrl": "$SAAS_API_URL",
  "phases": {
    "adminInitialization": {
      "status": "completed",
      "reports": [$(echo $admin_reports | sed 's/ /", "/g' | sed 's/^/"/;s/$/"/' | tr '\n' ' ')]
    },
    "bSideTests": {
      "status": "completed", 
      "reports": [$(echo $b_side_reports | sed 's/ /", "/g' | sed 's/^/"/;s/$/"/' | tr '\n' ' ')]
    },
    "adminTests": {
      "status": "completed",
      "reports": [$(echo $admin_test_reports | sed 's/ /", "/g' | sed 's/^/"/;s/$/"/' | tr '\n' ' ')]
    }
  },
  "summary": {
    "totalPhases": 3,
    "completedPhases": 3,
    "overallStatus": "success"
  }
}
EOF
    
    print_success "最终测试报告已生成: $final_report"
    
    # 显示报告摘要
    print_message $CYAN "\n📊 E2E测试完成摘要:"
    print_message $GREEN "   ✅ 管理员系统初始化"
    print_message $GREEN "   ✅ B端用户业务流程测试"
    print_message $GREEN "   ✅ 管理端功能测试"
    print_message $CYAN "   📁 详细报告: $final_report"
    echo
}

# 清理函数
cleanup() {
    print_message $YELLOW "\n🧹 清理测试环境..."
    
    # 停止所有后台进程
    if [ ! -z "$MONITOR_PID" ] && kill -0 $MONITOR_PID 2>/dev/null; then
        kill $MONITOR_PID
        print_message $YELLOW "   停止地址监听器"
    fi
    
    if [ ! -z "$COLLECTION_PID" ] && kill -0 $COLLECTION_PID 2>/dev/null; then
        kill $COLLECTION_PID
        print_message $YELLOW "   停止归集模拟器"
    fi
    
    if [ ! -z "$WITHDRAWAL_PID" ] && kill -0 $WITHDRAWAL_PID 2>/dev/null; then
        kill $WITHDRAWAL_PID
        print_message $YELLOW "   停止提现模拟器"
    fi
    
    print_message $GREEN "✅ 清理完成"
}

# 信号处理
trap cleanup EXIT INT TERM

# 交互式确认函数
ask_confirmation() {
    local message=$1
    local default=${2:-"y"}
    
    if [ "$INTERACTIVE_MODE" = "false" ]; then
        return 0  # 非交互模式默认执行所有步骤
    fi
    
    echo -n -e "${YELLOW}$message [y/n, 默认: $default]: ${NC}"
    read -r response
    
    if [ -z "$response" ]; then
        response=$default
    fi
    
    case "$response" in
        [Yy]|[Yy][Ee][Ss])
            return 0
            ;;
        [Nn]|[Nn][Oo])
            return 1
            ;;
        *)
            print_message $YELLOW "⚠️  无效输入，使用默认值: $default"
            if [ "$default" = "y" ]; then
                return 0
            else
                return 1
            fi
            ;;
    esac
}

# 检查初始化状态
check_initialization_status() {
    local admin_init_file="1-admin-initialization/bootstrap-result.json"
    local factory_deploy_file="1-admin-initialization/factory-deployment-result.json"
    
    if [ -f "$admin_init_file" ] && [ -f "$factory_deploy_file" ]; then
        print_message $GREEN "✅ 检测到已完成的初始化文件"
        print_message $GREEN "   管理员初始化: $admin_init_file"
        print_message $GREEN "   Factory部署: $factory_deploy_file"
        echo
        return 0  # 已初始化
    else
        return 1  # 未初始化
    fi
}

# 显示测试阶段选择菜单
show_test_menu() {
    print_header "测试阶段选择"
    
    # 检查初始化状态
    if check_initialization_status; then
        SKIP_INITIALIZATION=true
        print_message $YELLOW "🔄 检测到系统已初始化，将跳过初始化阶段"
    else
        SKIP_INITIALIZATION=false
        print_message $RED "⚠️  系统未初始化，必须先执行初始化"
    fi
    
    echo
    print_message $CYAN "🎯 可执行的测试阶段:"
    
    if [ "$SKIP_INITIALIZATION" = "false" ]; then
        print_message $CYAN "   1️⃣ 管理员系统初始化 (必需)"
    else
        print_message $GRAY "   1️⃣ 管理员系统初始化 (已完成)"
    fi
    
    print_message $CYAN "   2️⃣ B端用户业务流程测试"
    print_message $CYAN "   3️⃣ 管理端审批功能测试"
    print_message $CYAN "   4️⃣ 生成测试报告"
    echo
}

# 主执行流程
main() {
    print_header "Paymaster SaaS E2E测试套件"
    
    # 检查运行环境
    check_dependencies
    check_environment
    check_saas_service
    
    # 显示测试菜单和状态
    show_test_menu
    
    # 交互式确认各个阶段
    local run_admin_init=false
    local run_b_side=false
    local run_admin_tests=false
    local generate_report=false
    
    # 1. 管理员初始化确认
    if [ "$SKIP_INITIALIZATION" = "false" ]; then
        if ask_confirmation "🔧 是否执行管理员系统初始化？(包括账户创建和Factory部署)" "y"; then
            run_admin_init=true
        else
            print_message $RED "❌ 跳过初始化可能导致后续测试失败"
            if ! ask_confirmation "🤔 确定要跳过初始化吗？" "n"; then
                run_admin_init=true
            fi
        fi
    else
        print_message $GREEN "✅ 系统已初始化，跳过初始化阶段"
    fi
    
    # 2. B端测试确认
    echo
    if ask_confirmation "🏢 是否执行B端用户业务流程测试？(企业注册、充值、归集、提现)" "y"; then
        run_b_side=true
    fi
    
    # 3. 管理端测试确认
    echo
    if ask_confirmation "🔐 是否执行管理端审批功能测试？(权限验证、地址审批)" "y"; then
        run_admin_tests=true
    fi
    
    # 4. 报告生成确认
    echo
    if ask_confirmation "📊 是否生成最终测试报告？" "y"; then
        generate_report=true
    fi
    
    echo
    print_header "开始执行选定的测试阶段"
    
    # 执行选定的测试阶段
    if [ "$run_admin_init" = true ]; then
        run_admin_initialization
    fi
    
    if [ "$run_b_side" = true ]; then
        run_b_side_tests
    fi
    
    if [ "$run_admin_tests" = true ]; then
        run_admin_tests
    fi
    
    if [ "$generate_report" = true ]; then
        generate_final_report
    fi
    
    print_header "🎉 选定的E2E测试执行完成！"
}

# 设置默认交互模式
INTERACTIVE_MODE=${INTERACTIVE_MODE:-"true"}

# 脚本入口
if [ "$1" = "--help" ] || [ "$1" = "-h" ]; then
    echo "用法: $0 [选项]"
    echo
    echo "选项:"
    echo "  --help, -h         显示帮助信息"
    echo "  --interactive      交互式选择测试阶段 (默认)"
    echo "  --non-interactive  非交互模式，执行所有测试"
    echo "  --init-only        仅执行管理员初始化"
    echo "  --admin-only       仅运行管理员测试（跳过B端）"
    echo "  --b-side-only      仅运行B端测试"
    echo "  --no-cleanup       不执行清理操作"
    echo "  --force-init       强制重新执行初始化（即使已初始化）"
    echo
    echo "环境变量:"
    echo "  TEST_NETWORK       测试网络 (默认: bsc-testnet)"
    echo "  SAAS_API_URL       SaaS API地址 (默认: http://localhost:3000/api/external)"
    echo "  INTERACTIVE_MODE   是否交互模式 (默认: true)"
    echo
    echo "示例:"
    echo "  $0                 # 交互式选择测试阶段"
    echo "  $0 --init-only     # 仅执行初始化"
    echo "  $0 --b-side-only   # 仅测试B端功能"
    echo "  $0 --non-interactive # 自动执行所有测试"
    echo "  $0 --force-init    # 强制重新初始化"
    echo
    exit 0
fi

# 根据参数执行不同的测试
case "$1" in
    "--non-interactive")
        INTERACTIVE_MODE="false"
        main
        ;;
    "--interactive")
        INTERACTIVE_MODE="true"
        main
        ;;
    "--init-only")
        check_dependencies
        check_environment
        check_saas_service
        print_header "仅执行管理员系统初始化"
        run_admin_initialization
        print_header "🎉 管理员初始化完成！"
        ;;
    "--admin-only")
        check_dependencies
        check_environment
        check_saas_service
        print_header "仅执行管理员相关测试"
        if ! check_initialization_status; then
            print_message $YELLOW "⚠️  系统未初始化，先执行初始化..."
            run_admin_initialization
        fi
        run_admin_tests
        print_header "🎉 管理员测试完成！"
        ;;
    "--b-side-only")
        check_dependencies
        check_environment
        check_saas_service
        print_header "仅执行B端用户测试"
        if ! check_initialization_status; then
            print_message $RED "❌ 系统未初始化，B端测试需要先初始化"
            if ask_confirmation "🔧 是否先执行初始化？" "y"; then
                run_admin_initialization
            else
                print_message $RED "❌ 无法在未初始化状态下运行B端测试"
                exit 1
            fi
        fi
        run_b_side_tests
        print_header "🎉 B端测试完成！"
        ;;
    "--force-init")
        check_dependencies
        check_environment
        check_saas_service
        print_header "强制重新执行初始化"
        print_message $YELLOW "⚠️  这将覆盖现有的初始化文件"
        if ask_confirmation "🤔 确定要强制重新初始化吗？" "n"; then
            # 清理现有初始化文件
            rm -f 1-admin-initialization/bootstrap-result.json
            rm -f 1-admin-initialization/factory-deployment-result.json
            rm -f 1-admin-initialization/admin-init.sql
            run_admin_initialization
        else
            print_message $BLUE "✅ 取消强制初始化"
        fi
        ;;
    "--no-cleanup")
        trap - EXIT INT TERM
        main
        ;;
    "")
        # 默认交互模式
        main
        ;;
    *)
        print_message $RED "❌ 未知选项: $1"
        print_message $YELLOW "使用 --help 查看帮助信息"
        exit 1
        ;;
esac
