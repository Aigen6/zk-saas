# =============================================================================
# ZK SaaS API Dockerfile
# =============================================================================

FROM node:18-alpine AS builder

# 设置工作目录
WORKDIR /app

# 复制package文件
COPY saas/package*.json ./

# 安装依赖
RUN npm ci --only=production

# 复制saas源代码
COPY saas/ .

# 复制zksdk依赖
COPY zksdk/ ../zksdk/

# 复制合约artifacts文件
COPY contracts/artifacts/ ../contracts/artifacts/

# 编译TypeScript
RUN npm run build

# =============================================================================
# 生产镜像
# =============================================================================

FROM node:18-alpine AS production

# 安装必要的系统依赖
RUN apk add --no-cache \
    wget \
    curl \
    && rm -rf /var/cache/apk/*

# 创建应用用户
RUN addgroup -g 1001 -S nodejs && \
    adduser -S saas -u 1001

# 设置工作目录
WORKDIR /app

# 从builder阶段复制文件
COPY --from=builder --chown=saas:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=saas:nodejs /app/dist ./dist
COPY --from=builder --chown=saas:nodejs /app/package*.json ./
COPY --from=builder --chown=saas:nodejs /zksdk ../zksdk
COPY --from=builder --chown=saas:nodejs /contracts ../contracts

# 创建日志目录
RUN mkdir -p logs && chown saas:nodejs logs

# 切换到应用用户
USER saas

# 暴露端口
EXPOSE 3000

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/info || exit 1

# 启动命令
CMD ["node", "dist/server.js"]
