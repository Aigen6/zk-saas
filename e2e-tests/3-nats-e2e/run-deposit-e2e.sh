#!/bin/bash

# SaaS充值事件E2E测试启动脚本
echo "🚀 开始SaaS充值事件E2E测试"

# 设置工作目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SAAS_DIR="/Users/qizhongzhu/zk_saas/saas"
BLOCKSCANNER_DIR="/Users/qizhongzhu/zkpay/blockscanner"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_status() {
    echo -e "${BLUE}[$(date '+%H:%M:%S')]${NC} $1"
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

# 检查依赖
check_dependencies() {
    print_status "检查依赖..."
    
    # 检查NATS服务器
    if ! command -v nats-server &> /dev/null; then
        print_error "NATS服务器未安装，请运行: brew install nats-server"
        exit 1
    fi
    
    # 检查jq
    if ! command -v jq &> /dev/null; then
        print_warning "jq未安装，某些测试输出可能不美观"
    fi
    
    print_success "依赖检查完成"
}

# 启动NATS服务器
start_nats() {
    print_status "启动NATS服务器..."
    
    # 停止现有的NATS进程
    pkill -f "nats-server.*4222" 2>/dev/null || true
    sleep 2
    
    # 启动NATS服务器
    nats-server -p 4222 -DV > /tmp/nats-saas.log 2>&1 &
    NATS_PID=$!
    
    # 等待启动
    sleep 3
    
    if ps -p $NATS_PID > /dev/null; then
        print_success "NATS服务器启动成功 (PID: $NATS_PID)"
    else
        print_error "NATS服务器启动失败"
        cat /tmp/nats-saas.log
        exit 1
    fi
}

# 启动SaaS Backend (带NATS监听器)
start_saas_backend() {
    print_status "启动SaaS Backend..."
    
    cd "$SAAS_DIR"
    
    # 停止现有的SaaS进程
    pkill -f "nodemon.*saas\|ts-node.*server" 2>/dev/null || true
    sleep 2
    
    # 启动SaaS服务 (启用区块链监听器)
    DB_HOST=localhost \
    DB_PORT=5432 \
    DB_NAME=zkpay_saas \
    DB_USER=zkpay \
    DB_PASSWORD=zkpay \
    ENABLE_BLOCKCHAIN_MONITOR=true \
    NATS_URL=nats://localhost:4222 \
    LOG_LEVEL=debug \
    pnpm run dev > /tmp/saas-nats.log 2>&1 &
    
    SAAS_PID=$!
    
    # 等待启动
    sleep 5
    
    # 检查服务是否正常
    if curl -s http://localhost:3000/api/external/health > /dev/null; then
        print_success "SaaS Backend启动成功 (PID: $SAAS_PID)"
    else
        print_error "SaaS Backend启动失败"
        tail -20 /tmp/saas-nats.log
        exit 1
    fi
}

# 启动Webhook接收器
start_webhook_receiver() {
    print_status "启动Webhook接收器..."
    
    cd "$SCRIPT_DIR"
    
    # 创建简单的Webhook接收器
    cat > webhook-receiver.js << 'EOF'
const express = require('express');
const app = express();

app.use(express.json());

let receivedWebhooks = [];

app.post('/webhook', (req, res) => {
  const webhook = {
    timestamp: new Date().toISOString(),
    headers: req.headers,
    body: req.body
  };
  
  receivedWebhooks.push(webhook);
  
  console.log('\n🔔 收到Webhook通知:');
  console.log('时间:', webhook.timestamp);
  console.log('事件类型:', req.body.eventType);
  console.log('数据:', JSON.stringify(req.body.data, null, 2));
  
  res.json({ success: true, message: '通知已接收' });
});

app.get('/webhooks', (req, res) => {
  res.json({ 
    count: receivedWebhooks.length,
    webhooks: receivedWebhooks 
  });
});

const server = app.listen(8080, () => {
  console.log('🎯 Webhook接收器启动成功: http://localhost:8080/webhook');
});

process.on('SIGINT', () => {
  console.log('\n🔌 关闭Webhook接收器...');
  server.close();
  process.exit(0);
});
EOF

    node webhook-receiver.js > /tmp/webhook-receiver.log 2>&1 &
    WEBHOOK_PID=$!
    
    sleep 2
    print_success "Webhook接收器启动成功 (PID: $WEBHOOK_PID)"
}

# 运行充值事件测试
run_deposit_tests() {
    print_status "运行充值事件测试..."
    
    cd "$SCRIPT_DIR"
    
    # 运行测试脚本
    if [ -f "test-deposit-events.js" ]; then
        node test-deposit-events.js
    else
        print_error "测试脚本不存在: test-deposit-events.js"
        return 1
    fi
}

# 清理函数
cleanup() {
    print_status "清理测试环境..."
    
    # 停止所有服务
    pkill -f "nats-server.*4222" 2>/dev/null || true
    pkill -f "nodemon.*saas\|ts-node.*server" 2>/dev/null || true
    pkill -f "webhook-receiver" 2>/dev/null || true
    
    # 清理临时文件
    rm -f "$SCRIPT_DIR/webhook-receiver.js"
    
    print_success "清理完成"
}

# 捕获退出信号
trap cleanup EXIT

# 主流程
main() {
    print_status "=== SaaS充值事件E2E测试 ==="
    
    check_dependencies
    start_nats
    start_saas_backend
    start_webhook_receiver
    
    print_status "所有服务启动完成，等待5秒稳定..."
    sleep 5
    
    print_status "服务状态检查:"
    echo "  NATS: $(netstat -an | grep :4222 | wc -l | xargs) 个连接"
    echo "  SaaS: $(curl -s http://localhost:3000/api/external/health | jq -r '.data.status // "error"')"
    echo "  Webhook: $(curl -s http://localhost:8080/webhooks | jq -r '.count // "error"') 个已接收"
    
    run_deposit_tests
    
    print_success "E2E测试完成！"
    print_status "查看日志:"
    echo "  NATS日志: tail -f /tmp/nats-saas.log"
    echo "  SaaS日志: tail -f /tmp/saas-nats.log"
    echo "  Webhook日志: tail -f /tmp/webhook-receiver.log"
    
    # 保持运行，等待用户手动停止
    print_status "按Ctrl+C停止所有服务..."
    while true; do
        sleep 10
    done
}

# 运行主流程
main "$@"

