#!/usr/bin/env node

/**
 * 真实部署Factory合约到BSC测试网
 */

const colors = require('colors');

async function deployRealFactory() {
  console.log(colors.blue('🚀 开始真实部署Factory合约...'));
  
  try {
    // 设置环境变量
    process.env.DB_HOST = 'localhost';
    process.env.DB_PORT = '5432';
    process.env.DB_NAME = 'zkpay_saas';
    process.env.DB_USER = 'zkpay';
    process.env.DB_PASSWORD = 'zkpay';
    process.env.NODE_ENV = 'development';
    
    // 直接调用已编译的服务
    const path = require('path');
    const saasRoot = path.join(__dirname, '../saas');
    
    // 改为直接执行node脚本，在saas目录中运行
    const { spawn } = require('child_process');
    
    console.log(colors.yellow('🔧 切换到saas目录执行部署...'));
    
    // 创建临时部署脚本
    const deployScript = `
const { factoryDeploymentService } = require('./src/services/factory-deployment');
const { initializeDatabase } = require('./src/models');

async function deploy() {
  try {
    console.log('📊 初始化数据库连接...');
    await initializeDatabase();
    console.log('✅ 数据库连接成功');
    
    const chainId = '714';
    const masterOperatorAddress = '0x742d35Cc6634C0532925a3b8D0000000000000000';
    
    console.log('🔗 开始部署Factory合约到链 714...');
    console.log('👤 MasterOperator地址:', masterOperatorAddress);
    
    const deployResult = await factoryDeploymentService.deployFactory(chainId, masterOperatorAddress);
    
    console.log('🎉 Factory合约部署成功！');
    console.log('📄 部署结果:', JSON.stringify(deployResult, null, 2));
    
    // 验证数据库记录
    console.log('🔍 验证数据库记录...');
    const { GlobalContract } = require('./src/models/contracts');
    const factoryRecord = await GlobalContract.findOne({
      where: {
        chainId,
        contractType: 'wallet_factory',
        status: 'active'
      }
    });
    
    if (factoryRecord) {
      console.log('✅ Factory合约记录已保存到数据库');
      console.log('📊 数据库记录:', {
        chainId: factoryRecord.chainId,
        contractType: factoryRecord.contractType,
        contractAddress: factoryRecord.contractAddress,
        status: factoryRecord.status
      });
    } else {
      console.log('❌ 数据库中未找到Factory合约记录');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ 部署失败:', error.message);
    console.error('详细错误:', error);
    process.exit(1);
  }
}

deploy();
`;
    
    require('fs').writeFileSync(path.join(saasRoot, 'deploy-temp.js'), deployScript);
    
    // 在saas目录中执行
    const child = spawn('node', ['deploy-temp.js'], {
      cwd: saasRoot,
      stdio: 'inherit',
      env: {
        ...process.env,
        DB_HOST: 'localhost',
        DB_PORT: '5432',
        DB_NAME: 'zkpay_saas',
        DB_USER: 'zkpay',
        DB_PASSWORD: 'zkpay',
        NODE_ENV: 'development'
      }
    });
    
    return new Promise((resolve, reject) => {
      child.on('close', (code) => {
        // 清理临时文件
        try {
          require('fs').unlinkSync(path.join(saasRoot, 'deploy-temp.js'));
        } catch (e) {}
        
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`部署进程退出，代码: ${code}`));
        }
      });
    });
    
  } catch (error) {
    console.log(colors.red(`❌ Factory部署失败: ${error.message}`));
    console.error('详细错误信息:', error);
    process.exit(1);
  }
}

// 执行部署
if (require.main === module) {
  deployRealFactory().catch(console.error);
}

module.exports = { deployRealFactory };
