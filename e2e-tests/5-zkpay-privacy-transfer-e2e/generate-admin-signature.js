#!/usr/bin/env node

/**
 * 生成管理员签名工具
 * 为收款地址配置生成真实的RSA签名
 */

const crypto = require('crypto');
const { Client } = require('pg');

class AdminSignatureGenerator {
  constructor() {
    this.dbConfig = {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      database: process.env.DB_NAME || 'zkpay',
      user: process.env.DB_USER || 'zkpay',
      password: process.env.DB_PASSWORD || 'zkpay'
    };
    
    this.dbClient = null;
    
    // 生成测试用的管理员RSA密钥对
    this.adminKeyPair = null;
  }

  async initialize() {
    console.log('🚀 初始化管理员签名生成工具...');
    
    this.dbClient = new Client(this.dbConfig);
    await this.dbClient.connect();
    console.log('✅ 数据库连接成功');
    
    // 生成管理员RSA密钥对
    this.generateAdminKeyPair();
  }

  generateAdminKeyPair() {
    console.log('🔐 生成管理员RSA密钥对...');
    
    this.adminKeyPair = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });
    
    console.log('✅ 管理员密钥对生成完成');
    console.log('📋 公钥预览:');
    console.log(this.adminKeyPair.publicKey.substring(0, 100) + '...');
  }

  async generateSignatureForTestEnterprise() {
    console.log('\n🔍 查找测试企业配置...');
    
    // 查找测试企业
    const enterpriseResult = await this.dbClient.query(`
      SELECT id, name FROM enterprises 
      WHERE name LIKE '%714测试%' OR name LIKE '%test-714%'
      ORDER BY "createdAt" DESC
      LIMIT 1
    `);
    
    if (enterpriseResult.rows.length === 0) {
      throw new Error('未找到测试企业');
    }
    
    const enterprise = enterpriseResult.rows[0];
    console.log(`✅ 找到测试企业: ${enterprise.name}`);
    
    // 查找收款地址配置
    const configResult = await this.dbClient.query(`
      SELECT * FROM auto_collection_configs 
      WHERE "enterpriseId" = $1
    `, [enterprise.id]);
    
    if (configResult.rows.length === 0) {
      throw new Error('未找到收款地址配置');
    }
    
    const config = configResult.rows[0];
    console.log(`✅ 找到收款地址配置: ${config.targetAddress}`);
    
    // 生成新的salt和签名
    const salt = this.generateSalt();
    const timestamp = Date.now();
    
    const signatureData = JSON.stringify({
      enterpriseId: enterprise.id,
      targetAddress: config.targetAddress,
      salt: salt,
      timestamp: timestamp
    });
    
    console.log('\n📝 签名数据:');
    console.log(signatureData);
    
    // 生成RSA签名
    const signature = this.generateRSASignature(signatureData);
    
    console.log('\n🔐 生成的签名:');
    console.log(`Salt: ${salt}`);
    console.log(`Signature: ${signature.substring(0, 50)}...`);
    console.log(`Timestamp: ${timestamp} (${new Date(timestamp).toISOString()})`);
    
    // 验证签名
    const isValid = this.verifyRSASignature(signatureData, signature);
    console.log(`✅ 签名验证: ${isValid ? '通过' : '失败'}`);
    
    if (!isValid) {
      throw new Error('生成的签名验证失败');
    }
    
    // 更新数据库
    await this.updateDatabaseWithSignature(config.id, salt, signature);
    
    return {
      enterpriseId: enterprise.id,
      targetAddress: config.targetAddress,
      salt: salt,
      signature: signature,
      timestamp: timestamp,
      publicKey: this.adminKeyPair.publicKey
    };
  }

  generateSalt() {
    return crypto.randomBytes(16).toString('hex');
  }

  generateRSASignature(data) {
    const sign = crypto.createSign('RSA-SHA256');
    sign.update(data);
    sign.end();
    
    const signature = sign.sign(this.adminKeyPair.privateKey, 'base64');
    return signature;
  }

  verifyRSASignature(data, signature) {
    try {
      const verify = crypto.createVerify('RSA-SHA256');
      verify.update(data);
      verify.end();
      
      return verify.verify(this.adminKeyPair.publicKey, signature, 'base64');
    } catch (error) {
      console.error('签名验证错误:', error);
      return false;
    }
  }

  async updateDatabaseWithSignature(configId, salt, signature) {
    console.log('\n💾 更新数据库签名信息...');
    
    await this.dbClient.query(`
      UPDATE auto_collection_configs 
      SET 
        salt = $1,
        "blockchainSignature" = $2,
        "targetAddressStatus" = 'verified',
        "approvedAt" = NOW(),
        "updatedAt" = NOW()
      WHERE id = $3
    `, [salt, signature, configId]);
    
    console.log('✅ 数据库更新完成');
  }

  async showUpdatedConfig() {
    console.log('\n📊 更新后的配置:');
    
    const result = await this.dbClient.query(`
      SELECT 
        e.name as enterprise_name,
        acc."targetAddress",
        acc.salt,
        acc."blockchainSignature",
        acc."targetAddressStatus",
        acc."approvedAt"
      FROM auto_collection_configs acc
      JOIN enterprises e ON acc."enterpriseId" = e.id
      WHERE e.name LIKE '%714测试%' OR e.name LIKE '%test-714%'
    `);
    
    if (result.rows.length > 0) {
      const config = result.rows[0];
      console.log(`🏢 企业: ${config.enterprise_name}`);
      console.log(`📍 目标地址: ${config.targetAddress}`);
      console.log(`🧂 Salt: ${config.salt}`);
      console.log(`🔐 签名: ${config.blockchainSignature.substring(0, 50)}...`);
      console.log(`✅ 状态: ${config.targetAddressStatus}`);
      console.log(`📅 批准时间: ${config.approvedAt}`);
    }
  }

  async saveAdminKeyToFile() {
    const fs = require('fs');
    const path = require('path');
    
    // 创建keys目录
    const keysDir = path.join(__dirname, '../../saas/keys');
    if (!fs.existsSync(keysDir)) {
      fs.mkdirSync(keysDir, { recursive: true });
    }
    
    // 保存公钥
    const publicKeyPath = path.join(keysDir, 'admin_public_key.pem');
    fs.writeFileSync(publicKeyPath, this.adminKeyPair.publicKey);
    
    // 保存私钥（仅用于测试）
    const privateKeyPath = path.join(keysDir, 'admin_private_key.pem');
    fs.writeFileSync(privateKeyPath, this.adminKeyPair.privateKey);
    
    console.log('\n💾 管理员密钥已保存:');
    console.log(`   公钥: ${publicKeyPath}`);
    console.log(`   私钥: ${privateKeyPath}`);
    console.log('⚠️  私钥仅用于测试，生产环境请安全保管');
  }

  async cleanup() {
    if (this.dbClient) {
      await this.dbClient.end();
    }
  }
}

async function main() {
  const generator = new AdminSignatureGenerator();
  
  try {
    await generator.initialize();
    
    const args = process.argv.slice(2);
    const command = args[0] || 'generate';
    
    switch (command) {
      case 'generate':
        const result = await generator.generateSignatureForTestEnterprise();
        await generator.showUpdatedConfig();
        await generator.saveAdminKeyToFile();
        
        console.log('\n🎉 管理员签名生成完成！');
        console.log('💡 现在可以启动定时任务，签名验证将会通过');
        break;
        
      case 'show':
        await generator.showUpdatedConfig();
        break;
        
      default:
        console.log('可用命令:');
        console.log('  generate - 生成管理员签名 (默认)');
        console.log('  show     - 显示当前配置');
        break;
    }
    
  } catch (error) {
    console.error('❌ 操作失败:', error);
    process.exit(1);
  } finally {
    await generator.cleanup();
  }
}

if (require.main === module) {
  main().catch(console.error);
}

