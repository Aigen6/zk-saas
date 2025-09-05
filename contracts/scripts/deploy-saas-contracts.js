/**
 * SaaS合约部署脚本
 * 编译并部署Factory和Enterprise合约
 */
const { ethers } = require('hardhat');
const fs = require('fs');
const path = require('path');

async function main() {
  console.log('🚀 开始编译和部署SaaS合约...');

  // 获取部署者账户
  const [deployer] = await ethers.getSigners();
  console.log(`📋 部署账户: ${deployer.address}`);
  console.log(`💰 账户余额: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH`);

  // 1. 编译并部署GlobalWalletFactory
  console.log('\n📄 编译GlobalWalletFactory合约...');
  const GlobalWalletFactory = await ethers.getContractFactory('GlobalWalletFactory');
  
  console.log('⏳ 部署GlobalWalletFactory...');
  const factory = await GlobalWalletFactory.deploy();
  await factory.waitForDeployment();
  const factoryAddress = await factory.getAddress();
  
  console.log(`✅ GlobalWalletFactory部署成功: ${factoryAddress}`);

  // 2. 编译并部署EnterpriseCollector（示例）
  console.log('\n📄 编译EnterpriseCollector合约...');
  const EnterpriseCollector = await ethers.getContractFactory('EnterpriseCollector');
  
  // 示例参数
  const enterpriseId = ethers.keccak256(ethers.toUtf8Bytes('example-enterprise'));
  const operatorAddress = deployer.address; // 使用部署者作为操作员
  
  console.log('⏳ 部署EnterpriseCollector示例...');
  const enterprise = await EnterpriseCollector.deploy(
    enterpriseId,
    factoryAddress,
    operatorAddress
  );
  await enterprise.waitForDeployment();
  const enterpriseAddress = await enterprise.getAddress();
  
  console.log(`✅ EnterpriseCollector部署成功: ${enterpriseAddress}`);

  // 3. 验证部署
  console.log('\n🔍 验证合约部署...');
  
  // 验证Factory
  const totalWallets = await factory.totalWallets();
  const masterOperator = await factory.masterOperator();
  console.log(`Factory状态: 总钱包数=${totalWallets}, MasterOperator=${masterOperator}`);
  
  // 验证Enterprise
  const factoryFromEnterprise = await enterprise.walletFactory();
  const enterpriseOperator = await enterprise.enterpriseOperator();
  console.log(`Enterprise状态: Factory=${factoryFromEnterprise}, Operator=${enterpriseOperator}`);

  // 4. 测试创建钱包
  console.log('\n🧪 测试钱包创建...');
  const createTx = await factory.createWallet(enterpriseAddress);
  const receipt = await createTx.wait();
  
  // 解析事件获取钱包地址
  const walletCreatedEvent = receipt.logs.find(log => {
    try {
      const parsedLog = factory.interface.parseLog(log);
      return parsedLog?.name === 'WalletCreated';
    } catch {
      return false;
    }
  });
  
  if (walletCreatedEvent) {
    const parsedEvent = factory.interface.parseLog(walletCreatedEvent);
    const walletAddress = parsedEvent.args.wallet;
    console.log(`✅ 测试钱包创建成功: ${walletAddress}`);
  }

  // 5. 保存部署信息和字节码
  const deploymentInfo = {
    network: await ethers.provider.getNetwork().then(n => n.name),
    chainId: await ethers.provider.getNetwork().then(n => n.chainId.toString()),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      GlobalWalletFactory: {
        address: factoryAddress,
        deploymentTx: factory.deploymentTransaction()?.hash
      },
      EnterpriseCollector: {
        address: enterpriseAddress,
        deploymentTx: enterprise.deploymentTransaction()?.hash
      }
    },
    testWallet: walletCreatedEvent ? 
      factory.interface.parseLog(walletCreatedEvent).args.wallet : null
  };

  // 保存部署信息
  const deploymentFile = path.join(__dirname, '../config', `deployment-${deploymentInfo.chainId}.json`);
  fs.writeFileSync(deploymentFile, JSON.stringify(deploymentInfo, null, 2));
  console.log(`📁 部署信息已保存: ${deploymentFile}`);

  // 保存合约字节码到环境变量文件
  const factoryArtifact = await ethers.getContractFactory('GlobalWalletFactory');
  const enterpriseArtifact = await ethers.getContractFactory('EnterpriseCollector');
  
  const envContent = `
# 合约字节码 (由deploy-saas-contracts.js生成)
FACTORY_CONTRACT_BYTECODE=${factoryArtifact.bytecode}
ENTERPRISE_CONTRACT_BYTECODE=${enterpriseArtifact.bytecode}

# 部署信息
DEPLOYED_FACTORY_ADDRESS_${deploymentInfo.chainId}=${factoryAddress}
DEPLOYED_ENTERPRISE_ADDRESS_${deploymentInfo.chainId}=${enterpriseAddress}
`;

  const envFile = path.join(__dirname, '../config', `contracts-${deploymentInfo.chainId}.env`);
  fs.writeFileSync(envFile, envContent);
  console.log(`📁 合约字节码已保存: ${envFile}`);

  console.log('\n🎉 SaaS合约部署完成！');
  console.log('📋 部署摘要:');
  console.log(`   网络: ${deploymentInfo.network} (${deploymentInfo.chainId})`);
  console.log(`   GlobalWalletFactory: ${factoryAddress}`);
  console.log(`   EnterpriseCollector示例: ${enterpriseAddress}`);
  console.log(`   测试钱包: ${deploymentInfo.testWallet || '未创建'}`);
  
  console.log('\n📝 下一步操作:');
  console.log('1. 将生成的字节码复制到SaaS服务的.env文件中');
  console.log('2. 配置RPC节点和部署私钥');
  console.log('3. 启动SaaS服务并测试Factory部署接口');
}

// 错误处理
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('💥 部署失败:', error);
    process.exit(1);
  });
