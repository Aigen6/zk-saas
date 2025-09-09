#!/bin/bash
# create-deployment-package.sh
# 创建ZK SaaS部署包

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
PACKAGE_NAME="zk-saas-deploy"
PACKAGE_DIR="$HOME/$PACKAGE_NAME"
ARCHIVE_NAME="$PACKAGE_NAME-$(date +%Y%m%d_%H%M%S).tar.gz"

echo "📦 创建ZK SaaS部署包..."

# 1. 检查必需文件
log_info "检查必需文件..."

REQUIRED_FILES=(
    ".env"
    "docker-compose.yml"
    "deploy-with-database.sh"
    "verify-database.sh"
    "database-init"
    "saas/keys"
)

for file in "${REQUIRED_FILES[@]}"; do
    if [ ! -e "$file" ]; then
        log_error "缺少必需文件: $file"
        exit 1
    fi
done

log_success "所有必需文件检查通过"

# 2. 清理旧的部署包
if [ -d "$PACKAGE_DIR" ]; then
    log_info "清理旧的部署包目录..."
    rm -rf "$PACKAGE_DIR"
fi

# 3. 创建部署包目录
log_info "创建部署包目录: $PACKAGE_DIR"
mkdir -p "$PACKAGE_DIR"

# 4. 复制核心文件
log_info "复制核心文件..."

# 数据库初始化脚本
cp -r database-init "$PACKAGE_DIR/"
log_success "  ✅ 数据库初始化脚本"

# 密钥文件
cp -r saas/keys "$PACKAGE_DIR/"
log_success "  ✅ RSA密钥文件"

# 配置文件
cp .env "$PACKAGE_DIR/"
cp docker-compose.yml "$PACKAGE_DIR/"
log_success "  ✅ 配置文件"

# 部署脚本
cp deploy-with-database.sh "$PACKAGE_DIR/"
cp deploy-production.sh "$PACKAGE_DIR/"
cp verify-database.sh "$PACKAGE_DIR/"
chmod +x "$PACKAGE_DIR/deploy-with-database.sh"
chmod +x "$PACKAGE_DIR/deploy-production.sh"
chmod +x "$PACKAGE_DIR/verify-database.sh"
log_success "  ✅ 部署脚本"

# 文档
cp DATABASE_MIGRATION_GUIDE.md "$PACKAGE_DIR/"
cp DEPLOYMENT_CONFIG.md "$PACKAGE_DIR/"
cp DEPLOYMENT_INSTRUCTIONS.md "$PACKAGE_DIR/"
cp MANUAL_CONFIG_GUIDE.md "$PACKAGE_DIR/"
log_success "  ✅ 部署文档"

# 5. 创建部署包信息文件
log_info "创建部署包信息..."

cat > "$PACKAGE_DIR/PACKAGE_INFO.md" << EOF
# ZK SaaS 部署包信息

## 📦 包信息
- **创建时间**: $(date)
- **Docker镜像**: ploto/zk-saas-api:zkpay
- **架构**: linux/amd64
- **版本**: 1.0.0

## 📁 包内容
- \`database-init/\` - 数据库初始化SQL脚本
- \`keys/\` - RSA密钥文件
- \`.env\` - 环境变量配置
- \`docker-compose.yml\` - Docker服务配置
- \`deploy-with-database.sh\` - 一键部署脚本
- \`verify-database.sh\` - 数据库验证脚本
- \`*.md\` - 部署文档

## 🚀 快速部署
\`\`\`bash
# 1. 解压部署包
tar -xzf $ARCHIVE_NAME
cd $PACKAGE_NAME

# 2. 手工配置环境变量（重要！）
vim docker-compose.yml  # 修改JWT_SECRET和数据库密码

# 3. 执行生产部署（推荐）
./deploy-production.sh

# 或者基础部署
./deploy-with-database.sh

# 4. 验证部署
./verify-database.sh
\`\`\`

## 🔑 默认账户
- **超级管理员**: super_admin / admin123
- **测试企业**: c9f830ca-4d81-446f-8fb1-79c5a4abd537
- **API Key**: ak_e6cb101bb435dc6e3f209ad3d650afb176425175caaeaf70eb1cbd8ab9dff543

## 🏭 合约地址
- **Wallet Factory**: 0x664a65Ed150F3E67b8d1E06b523435700886A940
- **支持链**: BSC主网 (ChainId: 714)
EOF

# 6. 创建快速部署脚本
log_info "创建快速部署脚本..."

cat > "$PACKAGE_DIR/quick-deploy.sh" << 'EOF'
#!/bin/bash
# 快速部署脚本

echo "🚀 ZK SaaS 快速部署"
echo "===================="

# 检查Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker未安装，请先安装Docker"
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose未安装，请先安装Docker Compose"
    exit 1
fi

# 检查配置文件
if [ ! -f ".env" ]; then
    echo "❌ 未找到.env配置文件"
    exit 1
fi

echo "✅ 环境检查通过"
echo ""

# 提示用户检查配置
echo "📋 部署前检查："
echo "1. 请确认.env文件中的配置正确"
echo "2. 确保端口3000、5432、6379未被占用"
echo "3. 确保有足够的磁盘空间（至少2GB）"
echo ""

read -p "是否继续部署? (y/n): " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "部署已取消"
    exit 0
fi

# 执行部署
echo "开始部署..."
./deploy-with-database.sh

echo ""
echo "🎉 部署完成！"
echo "访问地址: http://localhost:3000"
echo "API文档: http://localhost:3000/api-docs"
EOF

chmod +x "$PACKAGE_DIR/quick-deploy.sh"

# 7. 创建README文件
cat > "$PACKAGE_DIR/README.md" << EOF
# ZK SaaS 部署包

这是ZK SaaS系统的完整部署包，包含所有必需的配置文件、数据库初始化脚本和部署工具。

## 🚀 快速开始

\`\`\`bash
# 1. 解压部署包
tar -xzf $ARCHIVE_NAME
cd $PACKAGE_NAME

# 2. 快速部署（推荐）
./quick-deploy.sh

# 或者手动部署
./deploy-with-database.sh
\`\`\`

## 📚 文档

- \`DEPLOYMENT_INSTRUCTIONS.md\` - 完整部署指南
- \`DATABASE_MIGRATION_GUIDE.md\` - 数据库迁移指南
- \`DEPLOYMENT_CONFIG.md\` - 配置说明
- \`PACKAGE_INFO.md\` - 部署包信息

## 🔧 验证

\`\`\`bash
# 验证部署
./verify-database.sh

# 检查服务
curl http://localhost:3000/api/health
\`\`\`

## 📞 支持

如有问题，请查看文档或联系技术支持。
EOF

# 8. 显示包内容
log_info "部署包内容："
find "$PACKAGE_DIR" -type f | sort | while read file; do
    size=$(ls -lh "$file" | awk '{print $5}')
    echo "  $(basename "$file") ($size)"
done

# 9. 创建压缩包
log_info "创建压缩包..."
cd "$HOME"
tar -czf "$ARCHIVE_NAME" "$PACKAGE_NAME"

# 10. 显示结果
ARCHIVE_SIZE=$(ls -lh "$ARCHIVE_NAME" | awk '{print $5}')
log_success "部署包创建完成！"

echo ""
echo "📦 部署包信息："
echo "  文件名: $ARCHIVE_NAME"
echo "  大小: $ARCHIVE_SIZE"
echo "  位置: $HOME/$ARCHIVE_NAME"
echo ""
echo "📋 部署包内容："
echo "  - 数据库初始化脚本 (6个SQL文件)"
echo "  - RSA密钥文件 (4个.pem文件)"
echo "  - Docker配置文件"
echo "  - 自动化部署脚本"
echo "  - 完整部署文档"
echo ""
echo "🚀 使用方法："
echo "  1. 上传 $ARCHIVE_NAME 到服务器"
echo "  2. 解压: tar -xzf $ARCHIVE_NAME"
echo "  3. 进入目录: cd $PACKAGE_NAME"
echo "  4. 执行部署: ./quick-deploy.sh"
echo ""
echo "🔗 Docker镜像："
echo "  ploto/zk-saas-api:zkpay (93.3MB, amd64)"
echo ""
echo "✅ 部署包已准备就绪！"
