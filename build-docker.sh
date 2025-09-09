#!/bin/bash

# =============================================================================
# ZK SaaS Docker 镜像构建脚本
# =============================================================================
# 
# 功能：
# 1. 编译TypeScript代码
# 2. 构建Docker镜像
# 3. 支持多环境构建（开发/测试/生产）
# 4. 自动版本标记
# 5. 推送到镜像仓库（可选）
#
# 使用方法：
#   ./build-docker.sh [环境] [版本] [推送选项]
#   
# 示例：
#   ./build-docker.sh dev latest           # 构建开发环境镜像
#   ./build-docker.sh prod v1.0.0 --push   # 构建生产环境镜像并推送
#   ./build-docker.sh test                  # 构建测试环境镜像
#
# =============================================================================

set -e  # 遇到错误立即退出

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

# 显示帮助信息
show_help() {
    echo "ZK SaaS Docker 镜像构建脚本"
    echo ""
    echo "用法: $0 [环境] [版本] [选项]"
    echo ""
    echo "环境:"
    echo "  dev      开发环境 (默认)"
    echo "  test     测试环境"
    echo "  prod     生产环境"
    echo ""
    echo "版本:"
    echo "  latest   最新版本 (默认)"
    echo "  v1.0.0   指定版本号"
    echo "  auto     自动生成版本号 (基于时间戳)"
    echo ""
    echo "选项:"
    echo "  --push              构建完成后推送到镜像仓库"
    echo "  --no-cache          不使用Docker缓存"
    echo "  --registry=URL      指定镜像仓库地址"
    echo "  --platform=ARCH     指定目标平台 (如 linux/amd64,linux/arm64)"
    echo "  --clean             构建前清理旧镜像"
    echo "  --help, -h          显示此帮助信息"
    echo ""
    echo "示例:"
    echo "  $0 dev latest"
    echo "  $0 prod v1.0.0 --push"
    echo "  $0 test auto --no-cache"
    echo "  $0 prod latest --push --registry=registry.example.com"
}

# 默认参数
ENVIRONMENT=${1:-dev}
VERSION=${2:-latest}
PUSH_IMAGE=false
NO_CACHE=false
REGISTRY=""
PLATFORM=""
CLEAN_IMAGES=false

# 解析命令行参数
for arg in "$@"; do
    case $arg in
        --push)
            PUSH_IMAGE=true
            shift
            ;;
        --no-cache)
            NO_CACHE=true
            shift
            ;;
        --registry=*)
            REGISTRY="${arg#*=}"
            shift
            ;;
        --platform=*)
            PLATFORM="${arg#*=}"
            shift
            ;;
        --clean)
            CLEAN_IMAGES=true
            shift
            ;;
        --help|-h)
            show_help
            exit 0
            ;;
    esac
done

# 项目配置
PROJECT_NAME="zk-saas"
SAAS_DIR="saas"
IMAGE_NAME="zkpay/zk-saas-api"
DOCKERFILE_PATH="./Dockerfile"

# 获取项目根目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$SCRIPT_DIR"

log_info "=== ZK SaaS Docker 构建开始 ==="
log_info "项目根目录: $PROJECT_ROOT"
log_info "环境: $ENVIRONMENT"
log_info "版本: $VERSION"

# 检查必要的工具
check_dependencies() {
    log_info "检查构建依赖..."
    
    if ! command -v docker &> /dev/null; then
        log_error "Docker 未安装或不在 PATH 中"
        exit 1
    fi
    
    if ! command -v node &> /dev/null; then
        log_error "Node.js 未安装或不在 PATH 中"
        exit 1
    fi
    
    if ! command -v npm &> /dev/null; then
        log_error "npm 未安装或不在 PATH 中"
        exit 1
    fi
    
    log_success "依赖检查完成"
}

# 清理旧镜像
clean_old_images() {
    if [ "$CLEAN_IMAGES" = true ]; then
        log_info "清理旧的Docker镜像..."
        
        # 删除悬空镜像
        docker image prune -f || true
        
        # 删除旧版本的项目镜像
        docker images "$IMAGE_NAME" --format "table {{.Repository}}:{{.Tag}}" | grep -v "REPOSITORY" | while read image; do
            if [ "$image" != "$IMAGE_NAME:$VERSION" ]; then
                log_info "删除旧镜像: $image"
                docker rmi "$image" || true
            fi
        done
        
        log_success "镜像清理完成"
    fi
}

# 生成版本号
generate_version() {
    if [ "$VERSION" = "auto" ]; then
        VERSION="v$(date +%Y%m%d-%H%M%S)"
        log_info "自动生成版本号: $VERSION"
    fi
}

# 编译TypeScript代码
build_typescript() {
    log_info "编译 TypeScript 代码..."
    
    cd "$PROJECT_ROOT/$SAAS_DIR"
    
    # 检查package.json是否存在
    if [ ! -f "package.json" ]; then
        log_error "未找到 package.json 文件"
        exit 1
    fi
    
    # 安装依赖
    log_info "安装 npm 依赖..."
    npm ci --production=false
    
    # 清理旧的构建文件
    if [ -d "dist" ]; then
        log_info "清理旧的构建文件..."
        rm -rf dist
    fi
    
    # 编译TypeScript
    log_info "执行 TypeScript 编译..."
    npm run build
    
    # 检查编译结果
    if [ ! -d "dist" ] || [ ! -f "dist/server.js" ]; then
        log_error "TypeScript 编译失败"
        exit 1
    fi
    
    log_success "TypeScript 编译完成"
    
    cd "$PROJECT_ROOT"
}

# 创建Dockerfile
create_dockerfile() {
    log_info "创建 Dockerfile..."
    
    cat > "$DOCKERFILE_PATH" << 'EOF'
# =============================================================================
# ZK SaaS API Docker 镜像
# =============================================================================

# 使用官方 Node.js 18 LTS 镜像作为基础镜像
FROM node:18-alpine AS base

# 设置工作目录
WORKDIR /app

# 安装系统依赖
RUN apk add --no-cache \
    dumb-init \
    curl \
    bash \
    && rm -rf /var/cache/apk/*

# 创建非root用户
RUN addgroup -g 1001 -S nodejs && \
    adduser -S saas -u 1001

# =============================================================================
# 依赖安装阶段
# =============================================================================
FROM base AS deps

# 复制package文件
COPY saas/package*.json ./

# 安装生产依赖
RUN npm ci --only=production && npm cache clean --force

# =============================================================================
# 构建阶段
# =============================================================================
FROM base AS builder

# 复制源代码和依赖
COPY saas/package*.json ./
COPY saas/tsconfig.json ./
COPY saas/src ./src

# 安装所有依赖（包括开发依赖）
RUN npm ci

# 构建应用
RUN npm run build

# =============================================================================
# 生产镜像
# =============================================================================
FROM base AS runner

# 设置环境变量
ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

# 创建必要的目录
RUN mkdir -p /app/logs /app/keys /app/data && \
    chown -R saas:nodejs /app

# 从deps阶段复制生产依赖
COPY --from=deps --chown=saas:nodejs /app/node_modules ./node_modules

# 从builder阶段复制构建结果
COPY --from=builder --chown=saas:nodejs /app/dist ./dist

# 复制必要的配置文件
COPY --chown=saas:nodejs saas/package.json ./

# 切换到非root用户
USER saas

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000/api/health || exit 1

# 暴露端口
EXPOSE 3000

# 启动应用
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.js"]
EOF

    log_success "Dockerfile 创建完成"
}

# 创建.dockerignore文件
create_dockerignore() {
    log_info "创建 .dockerignore 文件..."
    
    cat > ".dockerignore" << 'EOF'
# Node.js
node_modules/
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# TypeScript
*.tsbuildinfo

# 日志文件
logs/
*.log

# 环境变量文件
.env
.env.local
.env.development
.env.test
.env.production

# 临时文件
tmp/
temp/

# IDE文件
.vscode/
.idea/
*.swp
*.swo

# 操作系统文件
.DS_Store
Thumbs.db

# Git
.git/
.gitignore

# Docker
Dockerfile*
.dockerignore

# 测试文件
coverage/
.nyc_output/

# 缓存
.cache/

# 其他
*.pid
*.seed
*.pid.lock

# 开发工具
.eslintcache
.prettierignore

# 构建工具
dist/
build/

# 密钥文件（生产环境通过volume挂载）
keys/*.pem
keys/*.key

# 数据文件
data/
*.db
*.sqlite

# 备份文件
*.bak
*.backup
EOF

    log_success ".dockerignore 创建完成"
}

# 构建Docker镜像
build_docker_image() {
    log_info "构建 Docker 镜像..."
    
    # 构建参数
    BUILD_ARGS=""
    
    # 添加构建参数
    BUILD_ARGS="$BUILD_ARGS --build-arg NODE_ENV=$ENVIRONMENT"
    BUILD_ARGS="$BUILD_ARGS --build-arg BUILD_DATE=$(date -u +'%Y-%m-%dT%H:%M:%SZ')"
    BUILD_ARGS="$BUILD_ARGS --build-arg VERSION=$VERSION"
    
    # 添加标签
    FULL_IMAGE_NAME="$IMAGE_NAME:$VERSION"
    if [ -n "$REGISTRY" ]; then
        FULL_IMAGE_NAME="$REGISTRY/$FULL_IMAGE_NAME"
    fi
    
    TAGS="--tag $FULL_IMAGE_NAME"
    
    # 如果是latest版本，添加latest标签
    if [ "$VERSION" = "latest" ] || [ "$ENVIRONMENT" = "prod" ]; then
        LATEST_TAG="$IMAGE_NAME:latest"
        if [ -n "$REGISTRY" ]; then
            LATEST_TAG="$REGISTRY/$LATEST_TAG"
        fi
        TAGS="$TAGS --tag $LATEST_TAG"
    fi
    
    # 添加环境标签
    ENV_TAG="$IMAGE_NAME:$ENVIRONMENT"
    if [ -n "$REGISTRY" ]; then
        ENV_TAG="$REGISTRY/$ENV_TAG"
    fi
    TAGS="$TAGS --tag $ENV_TAG"
    
    # 构建选项
    BUILD_OPTIONS=""
    if [ "$NO_CACHE" = true ]; then
        BUILD_OPTIONS="$BUILD_OPTIONS --no-cache"
    fi
    
    if [ -n "$PLATFORM" ]; then
        BUILD_OPTIONS="$BUILD_OPTIONS --platform $PLATFORM"
    fi
    
    # 执行构建
    log_info "执行 Docker 构建命令..."
    log_info "镜像标签: $FULL_IMAGE_NAME"
    
    docker build \
        $BUILD_OPTIONS \
        $BUILD_ARGS \
        $TAGS \
        -f "$DOCKERFILE_PATH" \
        .
    
    if [ $? -eq 0 ]; then
        log_success "Docker 镜像构建成功: $FULL_IMAGE_NAME"
    else
        log_error "Docker 镜像构建失败"
        exit 1
    fi
}

# 推送镜像到仓库
push_image() {
    if [ "$PUSH_IMAGE" = true ]; then
        log_info "推送镜像到仓库..."
        
        FULL_IMAGE_NAME="$IMAGE_NAME:$VERSION"
        if [ -n "$REGISTRY" ]; then
            FULL_IMAGE_NAME="$REGISTRY/$FULL_IMAGE_NAME"
        fi
        
        docker push "$FULL_IMAGE_NAME"
        
        if [ $? -eq 0 ]; then
            log_success "镜像推送成功: $FULL_IMAGE_NAME"
        else
            log_error "镜像推送失败"
            exit 1
        fi
        
        # 推送其他标签
        if [ "$VERSION" = "latest" ] || [ "$ENVIRONMENT" = "prod" ]; then
            LATEST_TAG="$IMAGE_NAME:latest"
            if [ -n "$REGISTRY" ]; then
                LATEST_TAG="$REGISTRY/$LATEST_TAG"
            fi
            docker push "$LATEST_TAG"
        fi
        
        ENV_TAG="$IMAGE_NAME:$ENVIRONMENT"
        if [ -n "$REGISTRY" ]; then
            ENV_TAG="$REGISTRY/$ENV_TAG"
        fi
        docker push "$ENV_TAG"
    fi
}

# 显示构建信息
show_build_info() {
    log_info "=== 构建信息 ==="
    echo "项目名称: $PROJECT_NAME"
    echo "环境: $ENVIRONMENT"
    echo "版本: $VERSION"
    echo "镜像名称: $IMAGE_NAME:$VERSION"
    if [ -n "$REGISTRY" ]; then
        echo "镜像仓库: $REGISTRY"
    fi
    echo "推送镜像: $PUSH_IMAGE"
    echo "使用缓存: $([ "$NO_CACHE" = true ] && echo "否" || echo "是")"
    if [ -n "$PLATFORM" ]; then
        echo "目标平台: $PLATFORM"
    fi
    echo "构建时间: $(date)"
    echo "==================="
}

# 清理临时文件
cleanup() {
    log_info "清理临时文件..."
    
    # 删除Dockerfile（如果是脚本创建的）
    if [ -f "$DOCKERFILE_PATH" ]; then
        rm -f "$DOCKERFILE_PATH"
    fi
    
    # 删除.dockerignore（如果是脚本创建的）
    if [ -f ".dockerignore" ]; then
        rm -f ".dockerignore"
    fi
    
    log_success "清理完成"
}

# 主函数
main() {
    # 检查帮助参数
    if [ "$1" = "--help" ] || [ "$1" = "-h" ]; then
        show_help
        exit 0
    fi
    
    # 设置错误处理
    trap cleanup EXIT
    
    # 执行构建流程
    check_dependencies
    generate_version
    show_build_info
    clean_old_images
    build_typescript
    create_dockerfile
    create_dockerignore
    build_docker_image
    push_image
    
    log_success "=== Docker 镜像构建完成 ==="
    
    # 显示最终信息
    echo ""
    log_info "构建的镜像:"
    docker images "$IMAGE_NAME" --format "table {{.Repository}}:{{.Tag}}\t{{.Size}}\t{{.CreatedAt}}"
    
    echo ""
    log_info "运行镜像命令:"
    echo "docker run -d -p 3000:3000 --name zk-saas-api $IMAGE_NAME:$VERSION"
    
    if [ "$PUSH_IMAGE" = true ]; then
        echo ""
        log_info "镜像已推送到仓库，可以在其他环境使用:"
        echo "docker pull $IMAGE_NAME:$VERSION"
    fi
}

# 执行主函数
main "$@"
