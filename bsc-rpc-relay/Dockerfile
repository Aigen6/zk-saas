# BSC RPC中继节点 Docker镜像

FROM node:18-alpine

# 设置工作目录
WORKDIR /app

# 安装系统依赖
RUN apk add --no-cache \
    curl \
    bash \
    dumb-init \
    && rm -rf /var/cache/apk/*

# 复制package文件
COPY package*.json ./

# 安装依赖
RUN npm ci --only=production && npm cache clean --force

# 创建非root用户
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# 复制应用代码
COPY --chown=nodejs:nodejs . .

# 创建必要的目录
RUN mkdir -p logs config && \
    chown -R nodejs:nodejs logs config

# 设置权限
RUN chmod +x start.sh

# 切换到非root用户
USER nodejs

# 暴露端口
EXPOSE 8545

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:8545/health || exit 1

# 设置环境变量
ENV NODE_ENV=production
ENV PORT=8545
ENV LOG_LEVEL=info

# 使用dumb-init作为PID 1，确保信号正确处理
ENTRYPOINT ["dumb-init", "--"]

# 启动命令
CMD ["node", "server.js"]
