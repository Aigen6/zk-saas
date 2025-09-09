#!/bin/bash

# =============================================================================
# ZK SaaS Docker 镜像推送脚本 - 推送到 ploto 用户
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
DEFAULT_TAG="latest"
TAG="${1:-$DEFAULT_TAG}"

# 服务配置
declare -A SERVICES=(
    ["saas-api"]="./saas"
)

# 显示帮助信息
show_help() {
    cat << EOF
ZK SaaS Docker 镜像推送脚本

用法: $0 [选项] [TAG] [服务名...]

选项:
  -h, --help              显示帮助信息
  -t, --tag TAG           设置镜像标签 (默认: latest)
  --build-only           仅构建，不推送
  --push-only            仅推送已有镜像
  --no-cache             构建时不使用缓存
  --parallel             并行构建服务

服务名:
  saas-api               ZK SaaS API服务
  all                    所有服务

示例:
  $0                     构建并推送所有服务 (latest标签)
  $0 v1.0.0              构建并推送所有服务 (v1.0.0标签)
  $0 latest saas-api     构建并推送saas-api服务
  $0 --build-only        仅构建所有服务
  $0 --push-only latest  仅推送已有镜像

EOF
}

# 检查Docker是否运行
check_docker() {
    if ! docker info >/dev/null 2>&1; then
        log_error "Docker未运行，请启动Docker"
        exit 1
    fi
}

# 检查Docker Hub登录状态
check_docker_login() {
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
}

# 构建单个服务
build_service() {
    local service_name="$1"
    local build_context="${SERVICES[$service_name]}"
    local image_name="${DOCKER_NAMESPACE}/zk-${service_name}"
    local dockerfile_path="${build_context}/Dockerfile"
    
    if [ ! -d "$build_context" ]; then
        log_error "构建上下文不存在: $build_context"
        return 1
    fi
    
    if [ ! -f "$dockerfile_path" ]; then
        log_error "Dockerfile不存在: $dockerfile_path"
        return 1
    fi
    
    log_info "构建服务: $service_name"
    log_info "镜像名称: ${image_name}:${TAG}"
    log_info "构建上下文: $build_context"
    
    local build_args=""
    if [ "$NO_CACHE" = "true" ]; then
        build_args="$build_args --no-cache"
    fi
    
    if docker build $build_args \
        -f "$dockerfile_path" \
        -t "${image_name}:${TAG}" \
        "$build_context"; then
        log_success "构建成功: ${image_name}:${TAG}"
        return 0
    else
        log_error "构建失败: ${image_name}:${TAG}"
        return 1
    fi
}

# 推送单个服务
push_service() {
    local service_name="$1"
    local image_name="${DOCKER_NAMESPACE}/zk-${service_name}"
    local full_image="${image_name}:${TAG}"
    
    # 检查镜像是否存在
    if ! docker images --format "{{.Repository}}:{{.Tag}}" | grep -q "^${full_image}$"; then
        log_error "镜像不存在: $full_image"
        return 1
    fi
    
    log_info "推送镜像: $full_image"
    if docker push "$full_image"; then
        log_success "推送成功: $full_image"
        log_info "镜像地址: https://hub.docker.com/r/${DOCKER_NAMESPACE}/zk-${service_name}"
        return 0
    else
        log_error "推送失败: $full_image"
        return 1
    fi
}

# 处理单个服务
process_service() {
    local service_name="$1"
    local success=true
    
    if [ "$PUSH_ONLY" != "true" ]; then
        if ! build_service "$service_name"; then
            success=false
        fi
    fi
    
    if [ "$BUILD_ONLY" != "true" ] && [ "$success" = "true" ]; then
        if ! push_service "$service_name"; then
            success=false
        fi
    fi
    
    return $([ "$success" = "true" ] && echo 0 || echo 1)
}

# 并行处理服务
process_services_parallel() {
    local services=("$@")
    local pids=()
    local failed_services=()
    
    log_info "并行处理 ${#services[@]} 个服务..."
    
    for service in "${services[@]}"; do
        (
            if process_service "$service"; then
                echo "SUCCESS:$service"
            else
                echo "FAILED:$service"
            fi
        ) &
        pids+=($!)
    done
    
    # 等待所有进程完成
    for i in "${!pids[@]}"; do
        local pid=${pids[$i]}
        local service=${services[$i]}
        
        if wait $pid; then
            local result=$(jobs -p | grep -v $pid || echo "SUCCESS:$service")
            if [[ $result == FAILED:* ]]; then
                failed_services+=("$service")
            fi
        else
            failed_services+=("$service")
        fi
    done
    
    if [ ${#failed_services[@]} -gt 0 ]; then
        log_error "以下服务处理失败: ${failed_services[*]}"
        return 1
    fi
    
    return 0
}

# 串行处理服务
process_services_serial() {
    local services=("$@")
    local failed_services=()
    
    for service in "${services[@]}"; do
        if ! process_service "$service"; then
            failed_services+=("$service")
        fi
    done
    
    if [ ${#failed_services[@]} -gt 0 ]; then
        log_error "以下服务处理失败: ${failed_services[*]}"
        return 1
    fi
    
    return 0
}

# 主函数
main() {
    local build_services=()
    local parallel=false
    
    # 解析参数
    while [[ $# -gt 0 ]]; do
        case $1 in
            -h|--help)
                show_help
                exit 0
                ;;
            -t|--tag)
                TAG="$2"
                shift 2
                ;;
            --build-only)
                BUILD_ONLY="true"
                shift
                ;;
            --push-only)
                PUSH_ONLY="true"
                shift
                ;;
            --no-cache)
                NO_CACHE="true"
                shift
                ;;
            --parallel)
                parallel=true
                shift
                ;;
            all)
                build_services=($(printf '%s\n' "${!SERVICES[@]}" | sort))
                shift
                ;;
            saas-api)
                build_services+=("saas-api")
                shift
                ;;
            *)
                # 如果是标签格式，设置为TAG
                if [[ $1 =~ ^v?[0-9]+\.[0-9]+\.[0-9]+$ ]] || [[ $1 =~ ^(latest|dev|prod)$ ]]; then
                    TAG="$1"
                else
                    log_error "未知参数: $1"
                    show_help
                    exit 1
                fi
                shift
                ;;
        esac
    done
    
    # 如果没有指定服务，默认处理所有服务
    if [ ${#build_services[@]} -eq 0 ]; then
        build_services=($(printf '%s\n' "${!SERVICES[@]}" | sort))
    fi
    
    log_info "开始处理ZK SaaS Docker镜像..."
    log_info "Docker命名空间: $DOCKER_NAMESPACE"
    log_info "镜像标签: $TAG"
    log_info "处理服务: ${build_services[*]}"
    
    if [ "$BUILD_ONLY" = "true" ]; then
        log_info "模式: 仅构建"
    elif [ "$PUSH_ONLY" = "true" ]; then
        log_info "模式: 仅推送"
    else
        log_info "模式: 构建并推送"
    fi
    
    # 检查Docker
    check_docker
    
    # 如果需要推送，检查登录状态
    if [ "$BUILD_ONLY" != "true" ]; then
        check_docker_login
    fi
    
    # 处理服务
    local start_time=$(date +%s)
    
    if [ "$parallel" = "true" ]; then
        process_services_parallel "${build_services[@]}"
    else
        process_services_serial "${build_services[@]}"
    fi
    
    local end_time=$(date +%s)
    local duration=$((end_time - start_time))
    
    if [ $? -eq 0 ]; then
        log_success "所有服务处理完成！"
        log_info "总耗时: ${duration}秒"
        
        # 显示镜像信息
        log_info "生成的镜像:"
        for service in "${build_services[@]}"; do
            local image_name="${DOCKER_NAMESPACE}/zk-${service}:${TAG}"
            if docker images --format "table {{.Repository}}\t{{.Tag}}\t{{.ID}}\t{{.CreatedAt}}\t{{.Size}}" | grep -E "^${DOCKER_NAMESPACE}/zk-${service}\s+${TAG}"; then
                :
            fi
        done
        
        if [ "$BUILD_ONLY" != "true" ]; then
            log_info "Docker Hub地址: https://hub.docker.com/u/$DOCKER_NAMESPACE"
        fi
    else
        log_error "部分服务处理失败"
        exit 1
    fi
}

# 执行主函数
main "$@"
