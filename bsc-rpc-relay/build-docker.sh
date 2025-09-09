#!/bin/bash

# BSC RPC中继节点 Docker构建和推送脚本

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

# 配置变量
IMAGE_NAME="bsc-rpc-relay"
VERSION="1.0.0"
DOCKER_USERNAME="${DOCKER_USERNAME:-qizhongzhu}"  # 可以通过环境变量覆盖
REGISTRY="${REGISTRY:-docker.io}"
FULL_IMAGE_NAME="${REGISTRY}/${DOCKER_USERNAME}/${IMAGE_NAME}"

# 显示帮助信息
show_help() {
    echo "BSC RPC中继节点 Docker构建脚本"
    echo ""
    echo "用法:"
    echo "  $0 [命令] [选项]"
    echo ""
    echo "命令:"
    echo "  build     构建Docker镜像"
    echo "  push      推送镜像到Docker Hub"
    echo "  all       构建并推送镜像"
    echo "  clean     清理本地镜像"
    echo "  test      测试镜像"
    echo "  help      显示帮助"
    echo ""
    echo "选项:"
    echo "  --version VERSION    指定版本号 (默认: ${VERSION})"
    echo "  --username USERNAME  指定Docker Hub用户名 (默认: ${DOCKER_USERNAME})"
    echo "  --registry REGISTRY  指定镜像仓库 (默认: ${REGISTRY})"
    echo "  --platform PLATFORM  指定目标平台 (默认: linux/amd64)"
    echo ""
    echo "环境变量:"
    echo "  DOCKER_USERNAME      Docker Hub用户名"
    echo "  DOCKER_PASSWORD      Docker Hub密码"
    echo "  REGISTRY            镜像仓库地址"
    echo ""
    echo "示例:"
    echo "  $0 build --version 1.0.1"
    echo "  $0 push"
    echo "  $0 all --username myuser --version 2.0.0"
}

# 检查Docker是否安装
check_docker() {
    if ! command -v docker &> /dev/null; then
        log_error "Docker未安装，请先安装Docker"
        exit 1
    fi
    
    # 检查Docker是否运行
    if ! docker info &> /dev/null; then
        log_error "Docker未运行，请启动Docker"
        exit 1
    fi
    
    log_info "Docker版本: $(docker --version)"
}

# 检查Docker Buildx
check_buildx() {
    if ! docker buildx version &> /dev/null; then
        log_error "Docker Buildx未安装，请升级Docker到最新版本"
        exit 1
    fi
    
    log_info "Docker Buildx版本: $(docker buildx version)"
}

# 登录Docker Hub
docker_login() {
    if [ -n "$DOCKER_PASSWORD" ]; then
        log_info "使用环境变量登录Docker Hub..."
        echo "$DOCKER_PASSWORD" | docker login "$REGISTRY" -u "$DOCKER_USERNAME" --password-stdin
    else
        log_info "请登录Docker Hub..."
        docker login "$REGISTRY" -u "$DOCKER_USERNAME"
    fi
}

# 构建Docker镜像
build_image() {
    local platform=${1:-"linux/amd64"}
    
    log_info "开始构建Docker镜像..."
    log_info "镜像名称: ${FULL_IMAGE_NAME}:${VERSION}"
    log_info "目标平台: ${platform}"
    
    # 创建buildx构建器（如果不存在）
    if ! docker buildx ls | grep -q "bsc-relay-builder"; then
        log_info "创建Docker Buildx构建器..."
        docker buildx create --name bsc-relay-builder --use
    else
        docker buildx use bsc-relay-builder
    fi
    
    # 构建多平台镜像
    docker buildx build \
        --platform "${platform}" \
        --tag "${FULL_IMAGE_NAME}:${VERSION}" \
        --tag "${FULL_IMAGE_NAME}:latest" \
        --load \
        .
    
    log_info "Docker镜像构建完成"
    
    # 显示镜像信息
    docker images "${FULL_IMAGE_NAME}"
}

# 推送Docker镜像
push_image() {
    log_info "推送Docker镜像到 ${REGISTRY}..."
    
    # 登录Docker Hub
    docker_login
    
    # 推送镜像
    docker push "${FULL_IMAGE_NAME}:${VERSION}"
    docker push "${FULL_IMAGE_NAME}:latest"
    
    log_info "Docker镜像推送完成"
    log_info "镜像地址: ${FULL_IMAGE_NAME}:${VERSION}"
    log_info "最新版本: ${FULL_IMAGE_NAME}:latest"
}

# 测试Docker镜像
test_image() {
    log_info "测试Docker镜像..."
    
    # 停止可能运行的容器
    docker stop bsc-relay-test 2>/dev/null || true
    docker rm bsc-relay-test 2>/dev/null || true
    
    # 运行测试容器
    log_info "启动测试容器..."
    docker run -d \
        --name bsc-relay-test \
        -p 8546:8545 \
        -e LOG_LEVEL=info \
        "${FULL_IMAGE_NAME}:${VERSION}"
    
    # 等待服务启动
    log_info "等待服务启动..."
    sleep 10
    
    # 测试健康检查
    if curl -f http://localhost:8546/health &>/dev/null; then
        log_info "✅ 健康检查通过"
    else
        log_error "❌ 健康检查失败"
        docker logs bsc-relay-test
        docker stop bsc-relay-test
        docker rm bsc-relay-test
        exit 1
    fi
    
    # 测试RPC调用
    local result=$(curl -s -X POST http://localhost:8546 \
        -H "Content-Type: application/json" \
        -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}')
    
    if echo "$result" | grep -q "result"; then
        log_info "✅ RPC调用测试通过"
    else
        log_error "❌ RPC调用测试失败"
        echo "响应: $result"
        docker logs bsc-relay-test
        docker stop bsc-relay-test
        docker rm bsc-relay-test
        exit 1
    fi
    
    # 清理测试容器
    docker stop bsc-relay-test
    docker rm bsc-relay-test
    
    log_info "🎉 Docker镜像测试通过"
}

# 清理本地镜像
clean_images() {
    log_info "清理本地Docker镜像..."
    
    # 删除镜像
    docker rmi "${FULL_IMAGE_NAME}:${VERSION}" 2>/dev/null || true
    docker rmi "${FULL_IMAGE_NAME}:latest" 2>/dev/null || true
    
    # 清理构建缓存
    docker builder prune -f
    
    log_info "清理完成"
}

# 解析命令行参数
parse_args() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            --version)
                VERSION="$2"
                shift 2
                ;;
            --username)
                DOCKER_USERNAME="$2"
                FULL_IMAGE_NAME="${REGISTRY}/${DOCKER_USERNAME}/${IMAGE_NAME}"
                shift 2
                ;;
            --registry)
                REGISTRY="$2"
                FULL_IMAGE_NAME="${REGISTRY}/${DOCKER_USERNAME}/${IMAGE_NAME}"
                shift 2
                ;;
            --platform)
                PLATFORM="$2"
                shift 2
                ;;
            *)
                break
                ;;
        esac
    done
}

# 主函数
main() {
    local command=${1:-help}
    shift || true
    
    # 解析参数
    parse_args "$@"
    
    log_info "BSC RPC中继节点 Docker构建脚本"
    log_info "镜像: ${FULL_IMAGE_NAME}:${VERSION}"
    
    case $command in
        "build")
            check_docker
            check_buildx
            build_image "${PLATFORM:-linux/amd64}"
            ;;
        "push")
            check_docker
            push_image
            ;;
        "all")
            check_docker
            check_buildx
            build_image "${PLATFORM:-linux/amd64}"
            push_image
            ;;
        "test")
            check_docker
            test_image
            ;;
        "clean")
            check_docker
            clean_images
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
