#!/bin/bash

# ZK SaaS B端用户集成示例快速启动脚本
# 帮助用户快速设置环境并运行示例

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# 打印带颜色的消息
print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_header() {
    echo -e "${CYAN}$1${NC}"
}

# 检查命令是否存在
check_command() {
    if ! command -v $1 &> /dev/null; then
        print_error "$1 未安装，请先安装 $1"
        exit 1
    fi
}

# 显示欢迎信息
show_welcome() {
    clear
    print_header "╔══════════════════════════════════════════════════════════════╗"
    print_header "║                ZK SaaS B端用户集成示例快速启动                ║"
    print_header "║                                                              ║"
    print_header "║  本脚本将帮助您快速设置环境并运行集成示例                      ║"
    print_header "╚══════════════════════════════════════════════════════════════╝"
    echo
}

# 检查系统要求
check_requirements() {
    print_info "检查系统要求..."
    
    # 检查Node.js
    check_command "node"
    NODE_VERSION=$(node --version | cut -d'v' -f2)
    REQUIRED_NODE_VERSION="16.0.0"
    
    if [ "$(printf '%s\n' "$REQUIRED_NODE_VERSION" "$NODE_VERSION" | sort -V | head -n1)" != "$REQUIRED_NODE_VERSION" ]; then
        print_error "Node.js版本过低，需要 >= $REQUIRED_NODE_VERSION，当前版本: $NODE_VERSION"
        exit 1
    fi
    
    # 检查npm
    check_command "npm"
    
    print_success "系统要求检查通过"
    echo
}

# 安装依赖
install_dependencies() {
    print_info "安装项目依赖..."
    
    if [ -f "package.json" ]; then
        npm install
        print_success "依赖安装完成"
    else
        print_error "package.json 文件不存在"
        exit 1
    fi
    echo
}

# 设置环境配置
setup_environment() {
    print_info "设置环境配置..."
    
    # 复制环境变量模板
    if [ ! -f ".env" ]; then
        if [ -f "config/example.env" ]; then
            cp config/example.env .env
            print_success "已创建 .env 文件"
        else
            print_warning "config/example.env 文件不存在，跳过环境变量设置"
        fi
    else
        print_info ".env 文件已存在，跳过复制"
    fi
    
    # 创建日志目录
    mkdir -p logs
    touch logs/app.log
    print_success "日志目录已创建"
    
    # 创建测试报告目录
    mkdir -p test-reports
    print_success "测试报告目录已创建"
    
    echo
}

# 生成RSA密钥对
generate_keys() {
    print_info "生成RSA密钥对..."
    
    if [ -f "scripts/generate-keys.js" ]; then
        node scripts/generate-keys.js
        print_success "RSA密钥对生成完成"
    else
        print_warning "密钥生成脚本不存在，请手动配置RSA密钥"
    fi
    echo
}

# 验证配置
validate_config() {
    print_info "验证配置..."
    
    if [ -f "scripts/config-validator.js" ]; then
        node scripts/config-validator.js
    else
        print_warning "配置验证脚本不存在，跳过验证"
    fi
    echo
}

# 运行健康检查
health_check() {
    print_info "运行健康检查..."
    
    if [ -f "scripts/health-check.js" ]; then
        node scripts/health-check.js
    else
        print_warning "健康检查脚本不存在，跳过检查"
    fi
    echo
}

# 显示下一步指引
show_next_steps() {
    print_header "🎉 环境设置完成！"
    echo
    print_info "接下来您可以："
    echo
    echo "1. 配置企业认证信息："
    echo "   编辑 .env 文件，填入您的 API 密钥和私钥"
    echo
    echo "2. 运行交互式示例菜单："
    echo "   npm start"
    echo
    echo "3. 运行特定示例："
    echo "   npm run example:enterprise    # 企业注册示例"
    echo "   npm run example:address       # 地址生成示例"
    echo "   npm run example:payment       # 支付订单示例"
    echo
    echo "4. 查看帮助信息："
    echo "   npm start -- --help"
    echo
    echo "5. 运行健康检查："
    echo "   npm run health"
    echo
    print_info "更多信息请查看 README.md 文件"
    echo
}

# 询问用户确认
ask_confirmation() {
    while true; do
        read -p "是否继续? (y/n): " yn
        case $yn in
            [Yy]* ) return 0;;
            [Nn]* ) return 1;;
            * ) echo "请输入 y 或 n";;
        esac
    done
}

# 主函数
main() {
    show_welcome
    
    # 检查是否在正确的目录
    if [ ! -f "package.json" ] || [ ! -d "1-basic-integration" ]; then
        print_error "请在 b-side-examples 目录下运行此脚本"
        exit 1
    fi
    
    print_info "即将开始环境设置，这将："
    echo "  • 检查系统要求"
    echo "  • 安装项目依赖"
    echo "  • 设置环境配置"
    echo "  • 生成RSA密钥对"
    echo "  • 验证配置"
    echo "  • 运行健康检查"
    echo
    
    if ! ask_confirmation; then
        print_info "用户取消操作"
        exit 0
    fi
    
    echo
    
    # 执行设置步骤
    check_requirements
    install_dependencies
    setup_environment
    generate_keys
    validate_config
    health_check
    
    show_next_steps
}

# 处理命令行参数
case "${1:-}" in
    --help|-h)
        echo "ZK SaaS B端用户集成示例快速启动脚本"
        echo
        echo "用法:"
        echo "  $0                 运行完整的环境设置"
        echo "  $0 --help         显示此帮助信息"
        echo "  $0 --deps-only    仅安装依赖"
        echo "  $0 --config-only  仅设置配置"
        echo "  $0 --keys-only    仅生成密钥"
        echo "  $0 --check-only   仅运行检查"
        echo
        exit 0
        ;;
    --deps-only)
        show_welcome
        check_requirements
        install_dependencies
        print_success "依赖安装完成"
        exit 0
        ;;
    --config-only)
        show_welcome
        setup_environment
        print_success "配置设置完成"
        exit 0
        ;;
    --keys-only)
        show_welcome
        generate_keys
        print_success "密钥生成完成"
        exit 0
        ;;
    --check-only)
        show_welcome
        check_requirements
        validate_config
        health_check
        print_success "检查完成"
        exit 0
        ;;
    "")
        main
        ;;
    *)
        print_error "未知参数: $1"
        echo "使用 --help 查看帮助信息"
        exit 1
        ;;
esac
