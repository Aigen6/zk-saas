#!/bin/bash

# =============================================================================
# ZK SaaS API Docker 构建脚本
# =============================================================================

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

# 配置
DOCKER_NAMESPACE="ploto"
SERVICE_NAME="zk-saas-api"
IMAGE_NAME="${DOCKER_NAMESPACE}/${SERVICE_NAME}"
TAG="${1:-dev}"
DOCKERFILE_PATH="./saas/Dockerfile"
BUILD_CONTEXT="."
PUSH_TO_HUB="${2:-false}"

# 检查Docker是否运行
if ! docker info >/dev/null 2>&1; then
    log_error "Docker未运行，请启动Docker"
    exit 1
fi

# 检查Dockerfile是否存在
if [ ! -f "$DOCKERFILE_PATH" ]; then
    log_error "Dockerfile不存在: $DOCKERFILE_PATH"
    exit 1
fi

# 检查构建上下文是否存在
if [ ! -d "$BUILD_CONTEXT" ]; then
    log_error "构建上下文目录不存在: $BUILD_CONTEXT"
    exit 1
fi

log_info "开始构建ZK SaaS API Docker镜像..."
log_info "镜像名称: ${IMAGE_NAME}:${TAG}"
log_info "Dockerfile: ${DOCKERFILE_PATH}"
log_info "构建上下文: ${BUILD_CONTEXT}"

# 构建镜像
log_info "执行Docker构建..."
log_info "目标架构: linux/amd64"
if docker build \
    --platform linux/amd64 \
    -f "$DOCKERFILE_PATH" \
    -t "${IMAGE_NAME}:${TAG}" \
    "$BUILD_CONTEXT"; then
    
    log_success "Docker镜像构建成功: ${IMAGE_NAME}:${TAG}"
    
    # 显示镜像信息
    log_info "镜像信息:"
    docker images "${IMAGE_NAME}:${TAG}" --format "table {{.Repository}}\t{{.Tag}}\t{{.ID}}\t{{.CreatedAt}}\t{{.Size}}"
    
else
    log_error "Docker镜像构建失败"
    exit 1
fi

# 推送到Docker Hub
if [ "$PUSH_TO_HUB" = "true" ] || [ "$PUSH_TO_HUB" = "--push" ]; then
    log_info "推送镜像到Docker Hub (ploto账户)..."
    
    # 检查是否已登录Docker Hub
    if ! docker info | grep -q "Username:"; then
        log_warning "请先登录Docker Hub: docker login"
        read -p "是否现在登录? (y/n): " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            docker login
        else
            log_error "需要登录Docker Hub才能推送镜像"
            exit 1
        fi
    fi
    
    # 推送镜像
    log_info "推送: ${IMAGE_NAME}:${TAG}"
    if docker push "${IMAGE_NAME}:${TAG}"; then
        log_success "推送成功: ${IMAGE_NAME}:${TAG}"
        log_info "镜像地址: https://hub.docker.com/r/${DOCKER_NAMESPACE}/${SERVICE_NAME}"
    else
        log_error "推送失败: ${IMAGE_NAME}:${TAG}"
        exit 1
    fi
fi

# 可选：运行测试
if [ "$3" = "--test" ]; then
    log_info "运行容器测试..."
    
    # 启动测试容器
    CONTAINER_ID=$(docker run -d \
        -p 3000:3000 \
        -e NODE_ENV=test \
        "${IMAGE_NAME}:${TAG}")
    
    if [ $? -eq 0 ]; then
        log_info "测试容器启动成功: $CONTAINER_ID"
        
        # 等待容器启动
        sleep 10
        
        # 测试健康检查
        if curl -f http://localhost:3000/api/info >/dev/null 2>&1; then
            log_success "健康检查通过"
        else
            log_warning "健康检查失败"
        fi
        
        # 停止并删除测试容器
        docker stop "$CONTAINER_ID" >/dev/null
        docker rm "$CONTAINER_ID" >/dev/null
        log_info "测试容器已清理"
    else
        log_error "测试容器启动失败"
    fi
fi

log_success "构建完成！"
log_info "使用方法:"
log_info "  构建镜像: ./build-saas-docker.sh [TAG]"
log_info "  构建并推送: ./build-saas-docker.sh [TAG] --push"
log_info "  运行容器: docker run -p 3002:3000 ${IMAGE_NAME}:${TAG}"
log_info "  或者使用 docker-compose 配置文件"
