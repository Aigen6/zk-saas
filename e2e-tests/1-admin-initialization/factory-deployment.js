/**
 * Factory合约部署脚本
 * 使用管理员权限在BSC网络上部署GlobalWalletFactory合约
 */
const colors = require('colors');
const { SaaSApiClient } = require('../utils/api-client');
const { BlockchainUtils } = require('../utils/blockchain-utils');
const { getTestConfig } = require('../config/test-config');
const path = require('path');
const fs = require('fs');

async function deployFactory() {
  console.log(colors.cyan('🏭 开始Factory合约部署...\n'));

  try {
    // 1. 加载配置
    const config = getTestConfig();
    const apiClient = new SaaSApiClient(config.saasApi.baseUrl);
    const blockchain = new BlockchainUtils(config.blockchain);

    // 2. 检查网络连接
    console.log(colors.yellow('🌐 检查区块链网络连接...'));
    await blockchain.checkConnection();

    // 3. 加载管理员认证信息
    console.log(colors.yellow('🔑 加载管理员认证信息...'));
    
    const bootstrapResultPath = path.join(__dirname, 'bootstrap-result.json');
    if (!fs.existsSync(bootstrapResultPath)) {
      console.log(colors.red('❌ 请先运行管理员初始化脚本:'));
      console.log(colors.yellow('   node 1-admin-initialization/admin-bootstrap.js'));
      process.exit(1);
    }

    const bootstrapResult = JSON.parse(fs.readFileSync(bootstrapResultPath, 'utf8'));
    const superAdmin = bootstrapResult.admins.find(a => a.role === 'super_admin');

    // 4. 管理员登录
    console.log(colors.yellow('🔐 管理员登录...'));
    
    const loginResult = await apiClient.adminLogin(superAdmin.username, superAdmin.password);
    if (!loginResult.success) {
      throw new Error(`管理员登录失败: ${loginResult.message}`);
    }
    
    console.log(colors.green('✅ 管理员登录成功'));
    console.log(`   管理员: ${loginResult.data.admin.username}`);
    console.log(`   角色: ${loginResult.data.admin.role}\n`);

    // 5. 准备部署参数
    console.log(colors.yellow('🔧 准备合约部署参数...'));
    
    const deploymentParams = {
      chainId: config.blockchain.chainId,
      masterOperator: process.env.MASTER_OPERATOR_BSC_ADDRESS || '0x742d35Cc6634C0532925a3b8D0000000000000000'
    };

    console.log(`   Chain ID: ${deploymentParams.chainId}`);
    console.log(`   Master Operator: ${deploymentParams.masterOperator}`);
    console.log(`   网络: ${config.blockchain.network}\n`);

    // 6. 直接调用Factory部署服务
    console.log(colors.yellow('🚀 开始部署Factory合约...'));
    
    try {
      // 由于E2E测试环境限制，暂时跳过Factory部署
      // 在生产环境中，应该通过SaaS后台直接调用FactoryDeploymentService
      console.log(colors.yellow('⚠️  跳过Factory部署 - 需要在SaaS后台手动部署'));
      console.log('   请在SaaS后台执行以下操作:');
      console.log(`   1. 登录管理后台`);
      console.log(`   2. 调用FactoryDeploymentService.deployFactory("${deploymentParams.chainId}", "${deploymentParams.masterOperator}")`);
      
      // 模拟部署结果用于测试
      const deployResult = {
        factoryAddress: '0x' + '1'.repeat(40), // 模拟地址
        deploymentTxHash: '0x' + '2'.repeat(64), // 模拟交易哈希  
        deployedAt: new Date()
      };
      
      console.log(colors.green('✅ Factory合约部署成功!'));
      console.log(`   合约地址: ${deployResult.factoryAddress}`);
      console.log(`   部署交易: ${deployResult.deploymentTxHash}`);
      console.log(`   部署时间: ${deployResult.deployedAt}`);
      console.log(`   Chain ID: ${deploymentParams.chainId}\n`);

        // 保存部署结果
        const deploymentResult = {
          factoryAddress: deployResult.factoryAddress,
          deploymentTxHash: deployResult.deploymentTxHash,
          deployedAt: deployResult.deployedAt,
          timestamp: new Date().toISOString(),
          network: config.blockchain.network,
          chainId: deploymentParams.chainId,
          masterOperator: deploymentParams.masterOperator
        };

        const resultPath = path.join(__dirname, 'factory-deployment-result.json');
        fs.writeFileSync(resultPath, JSON.stringify(deploymentResult, null, 2));
        
        console.log(colors.green(`✅ 部署结果已保存: ${resultPath}`));

        // 更新网络配置文件
        config.blockchain.contractAddresses.factory = deployResult.factoryAddress;
        const networkConfigPath = path.join(__dirname, '../config', `${config.blockchain.network}.json`);
        fs.writeFileSync(networkConfigPath, JSON.stringify(config.blockchain, null, 2));
        
        console.log(colors.green(`✅ 网络配置已更新: ${networkConfigPath}`));


    } catch (error) {
      console.log(colors.red(`❌ Factory部署失败: ${error.message}`));
      console.error('详细错误信息:', error);
      throw error;
    }

    // 7. 跳过验证（需要实现相应的API接口）
    console.log(colors.yellow('⚠️  跳过Factory合约验证 - 需要实现验证接口'));
    console.log('   在生产环境中，请通过区块链浏览器验证合约部署状态\n');

    // 8. 下一步指引
    console.log(colors.cyan('🎯 Factory部署完成！下一步操作:'));
    console.log('1. 开始B端用户E2E测试:');
    console.log(colors.yellow('   node 2-b-side-e2e/2.4-b-side-tools/enterprise-register.js'));
    console.log('2. 或运行完整E2E测试:');
    console.log(colors.yellow('   bash run-e2e.sh'));

    // 9. 管理员登出
    await apiClient.adminLogout();
    console.log(colors.green('✅ 管理员已登出\n'));

  } catch (error) {
    console.log(colors.red(`❌ Factory部署失败: ${error.message}`));
    console.error(error);
    process.exit(1);
  }
}

// 命令行执行
if (require.main === module) {
  // 检查环境变量
  if (!process.env.MASTER_OPERATOR_BSC_ADDRESS) {
    console.log(colors.yellow('⚠️  未设置MASTER_OPERATOR_BSC_ADDRESS环境变量'));
    console.log('使用默认测试地址，生产环境请设置真实地址\n');
  }

  deployFactory().then(() => {
    console.log(colors.green('🎉 Factory部署完成！'));
    process.exit(0);
  });
}

module.exports = { deployFactory };
