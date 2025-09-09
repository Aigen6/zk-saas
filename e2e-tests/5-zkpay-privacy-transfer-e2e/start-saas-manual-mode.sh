#!/bin/bash

# 启动SaaS服务（手动模式）
# 在这个模式下，定时任务不会自动运行，只能通过API手动触发

echo "🚀 启动SaaS服务 (手动模式)..."

# 切换到SaaS目录
cd "$(dirname "$0")/../../saas" || exit 1

# 检查并杀死现有进程
echo "🔍 检查现有进程..."
pkill -f "node.*dist/server.js" || true
sleep 2

# 清理旧日志
echo "🧹 清理旧日志..."
rm -f logs/*.log 2>/dev/null || true
mkdir -p logs

# 设置环境变量 - 启用手动模式
export NODE_ENV=development
export SCHEDULER_MANUAL_MODE=true
export SCHEDULER_ENABLED=true
export LOG_LEVEL=info
export DB_NAME=zkpay_saas

# 确保编译是最新的
echo "🔧 编译TypeScript..."
npm run build

if [ $? -ne 0 ]; then
    echo "❌ 编译失败"
    exit 1
fi

# 启动服务（后台运行）
echo "🚀 启动SaaS服务..."
nohup node dist/server.js > logs/saas.log 2>&1 &
SAAS_PID=$!

echo "✅ SaaS服务已启动 (PID: $SAAS_PID)"
echo "📋 服务配置:"
echo "   - 端口: 3000"
echo "   - 模式: 手动触发定时任务"
echo "   - 日志: logs/saas.log"

# 等待服务启动
echo "⏳ 等待服务启动..."
sleep 5

# 检查服务状态
echo "🔍 检查服务状态..."
if curl -s http://localhost:3000/api/external/health > /dev/null; then
    echo "✅ SaaS服务运行正常"
    echo "🌐 健康检查: http://localhost:3000/api/external/health"
    echo "📚 API文档: http://localhost:3000/api-docs"
    echo ""
    echo "📋 手动触发定时任务API:"
    echo "   - 余额扫描: POST /api/external/admin/scheduler/balance-scan"
    echo "   - 转账执行: POST /api/external/admin/scheduler/transfer-execution"
    echo "   - Webhook重试: POST /api/external/admin/scheduler/webhook-retry"
    echo ""
    echo "🔧 管理API需要管理员Token，请先调用:"
    echo "   POST /api/external/admin/login"
    echo ""
else
    echo "❌ SaaS服务启动失败"
    echo "📋 查看日志: tail -f logs/saas.log"
    exit 1
fi

echo "PID:$SAAS_PID" > .saas_pid
echo "📝 进程ID已保存到 .saas_pid"
