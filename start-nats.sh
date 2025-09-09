#!/bin/bash

# 启动NATS服务器
echo "🚀 启动NATS服务器..."

# 检查NATS服务器是否已安装
if ! command -v nats-server &> /dev/null; then
    echo "❌ NATS服务器未安装"
    echo "请使用以下命令安装:"
    echo "  brew install nats-server"
    exit 1
fi

# 检查端口是否被占用
if lsof -i :4222 > /dev/null 2>&1; then
    echo "⚠️  端口4222已被占用，停止现有进程..."
    pkill -f "nats-server.*4222" || true
    sleep 2
fi

# 启动NATS服务器
echo "启动NATS服务器 (端口4222)..."
nats-server -p 4222 -DV &

# 等待启动
sleep 3

# 检查是否启动成功
if lsof -i :4222 > /dev/null 2>&1; then
    echo "✅ NATS服务器启动成功 (端口4222)"
    echo "📊 监听地址: nats://localhost:4222"
else
    echo "❌ NATS服务器启动失败"
    exit 1
fi

