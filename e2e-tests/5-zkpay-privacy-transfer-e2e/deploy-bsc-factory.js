#!/usr/bin/env node

/**
 * 通过SaaS管理员API部署BSC主网Factory合约
 */

const axios = require('axios');

class BSCFactoryDeployer {
  constructor() {
    this.saasBaseUrl = 'http://localhost:3000/api/external';
    this.adminToken = null;
  }

  async initialize() {
    console.log('🚀 初始化BSC Factory合约部署工具...');
    
    // 等待SaaS服务启动
    await this.waitForSaaS();
    
    // 管理员登录
    await this.adminLogin();
  }

  async waitForSaaS() {
    console.log('⏳ 等待SaaS服务启动...');
    
    let retries = 30;
    while (retries > 0) {
      try {
        const response = await axios.get(`${this.saasBaseUrl}/info`, { timeout: 2000 });
        if (response.status === 200) {
          console.log('✅ SaaS服务已启动');
          return;
        }
      } catch (error) {
        // 服务还未启动
      }
      
      await new Promise(resolve => setTimeout(resolve, 2000));
      retries--;
      process.stdout.write('.');
    }
    
    throw new Error('SaaS服务启动超时');
  }

  async adminLogin() {
    console.log('\n🔐 管理员登录...');
    
    try {
      const response = await axios.post(`${this.saasBaseUrl}/admin/login`, {
        username: 'super_admin',
        password: 'Admin123!@#'
      });
      
      if (response.data.success) {
        this.adminToken = response.data.data.token;
        console.log('✅ 管理员登录成功');
      } else {
        throw new Error(`登录失败: ${response.data.message}`);
      }
    } catch (error) {
      console.error('❌ 管理员登录失败:', error.response?.data || error.message);
      throw error;
    }
  }

  async deployFactoryToBSC() {
    console.log('\n🏗️  部署Factory合约到BSC主网...');
    
    try {
      const response = await axios.post(
        `${this.saasBaseUrl}/admin/contracts/deploy-factory`,
        {
          chainId: '714', // BSC主网的SLIP44 ID
          masterOperatorAddress: '0x9F537216EE9AC756DfD4b117B74870C8AcAaFE63' // 部署者地址作为master operator
        },
        {
          headers: {
            'X-ADMIN-TOKEN': this.adminToken,
            'Content-Type': 'application/json'
          }
        }
      );
      
      if (response.data.success) {
        const data = response.data.data;
        console.log('✅ Factory合约部署成功!');
        console.log(`📋 部署详情:`);
        console.log(`   链ID: ${data.chainId} (BSC主网)`);
        console.log(`   Factory地址: ${data.factoryAddress}`);
        console.log(`   部署交易: ${data.deploymentTxHash}`);
        console.log(`   Master Operator: ${data.masterOperatorAddress}`);
        console.log(`   部署时间: ${data.deployedAt}`);
        
        return data;
      } else {
        throw new Error(`部署失败: ${response.data.message}`);
      }
    } catch (error) {
      console.error('❌ Factory合约部署失败:', error.response?.data || error.message);
      throw error;
    }
  }

  async deployEnterpriseContract() {
    console.log('\n🏢 部署Enterprise合约给测试企业...');
    
    try {
      const response = await axios.post(
        `${this.saasBaseUrl}/admin/contracts/deploy-enterprise`,
        {
          enterpriseId: '459e380c-0891-4a8f-8669-d1c5c69f6f18', // 测试企业ID
          chainId: '714', // BSC主网
          operatorAddress: '0xaFc82D291399D2575B114eE48299c3e3f9Fb2230' // 我们的operator地址
        },
        {
          headers: {
            'X-ADMIN-TOKEN': this.adminToken,
            'Content-Type': 'application/json'
          }
        }
      );
      
      if (response.data.success) {
        const data = response.data.data;
        console.log('✅ Enterprise合约部署成功!');
        console.log(`📋 部署详情:`);
        console.log(`   企业ID: ${data.enterpriseId}`);
        console.log(`   链ID: ${data.chainId} (BSC主网)`);
        console.log(`   Enterprise合约地址: ${data.contractAddress}`);
        console.log(`   Operator地址: ${data.operatorAddress}`);
        console.log(`   部署交易: ${data.deploymentTxHash}`);
        console.log(`   部署时间: ${data.deployedAt}`);
        
        console.log('\n💰 现在可以向Enterprise合约地址转入TUSDT:');
        console.log(`   收集地址: ${data.contractAddress}`);
        console.log(`   目标代币: TUSDT (BSC主网)`);
        
        return data;
      } else {
        throw new Error(`部署失败: ${response.data.message}`);
      }
    } catch (error) {
      console.error('❌ Enterprise合约部署失败:', error.response?.data || error.message);
      throw error;
    }
  }

  async checkContractsStatus() {
    console.log('\n📊 检查合约状态...');
    
    try {
      const response = await axios.get(
        `${this.saasBaseUrl}/admin/contracts/status/714`,
        {
          headers: {
            'Authorization': `Bearer ${this.adminToken}`
          }
        }
      );
      
      if (response.data.success) {
        const data = response.data.data;
        console.log('📋 BSC主网合约状态:');
        
        if (data.factoryContract) {
          console.log(`   Factory: ${data.factoryContract.address} (${data.factoryContract.status})`);
        }
        
        if (data.enterpriseContracts && data.enterpriseContracts.length > 0) {
          console.log(`   Enterprise合约数量: ${data.enterpriseContracts.length}`);
          data.enterpriseContracts.forEach((contract, index) => {
            console.log(`   Enterprise ${index + 1}: ${contract.collectorContract}`);
          });
        }
        
        return data;
      } else {
        throw new Error(`查询失败: ${response.data.message}`);
      }
    } catch (error) {
      console.error('❌ 合约状态查询失败:', error.response?.data || error.message);
      throw error;
    }
  }
}

async function main() {
  const deployer = new BSCFactoryDeployer();
  
  try {
    await deployer.initialize();
    
    const args = process.argv.slice(2);
    const command = args[0] || 'deploy-all';
    
    switch (command) {
      case 'factory':
        await deployer.deployFactoryToBSC();
        break;
        
      case 'enterprise':
        await deployer.deployEnterpriseContract();
        break;
        
      case 'status':
        await deployer.checkContractsStatus();
        break;
        
      case 'deploy-all':
      default:
        console.log('🎯 开始完整部署流程...');
        await deployer.deployFactoryToBSC();
        await deployer.deployEnterpriseContract();
        await deployer.checkContractsStatus();
        
        console.log('\n🎉 BSC主网合约部署完成!');
        console.log('💡 现在可以向Enterprise合约地址转入TUSDT进行测试');
        break;
    }
    
  } catch (error) {
    console.error('❌ 部署失败:', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(console.error);
}
