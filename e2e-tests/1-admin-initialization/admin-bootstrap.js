/**
 * 管理员启动脚本
 * 1. 初始化管理员账户
 * 2. 验证SaaS服务状态
 * 3. 准备Factory合约部署
 */
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const colors = require('colors');
const path = require('path');
const { SaaSApiClient } = require('../utils/api-client');
const { getTestConfig, validateConfig, printConfig } = require('../config/test-config');

async function bootstrapAdmin() {
  console.log(colors.cyan('🚀 开始管理员系统初始化...\n'));

  try {
    // 1. 加载和验证配置
    const config = getTestConfig();
    validateConfig(config);
    printConfig(config);

    // 2. 检查SaaS服务状态
    console.log(colors.yellow('🔍 检查SaaS服务状态...'));
    const apiClient = new SaaSApiClient(config.saasApi.baseUrl);
    
    try {
      const healthCheck = await apiClient.healthCheck();
      console.log(colors.green('✅ SaaS服务运行正常'));
      console.log(`   状态: ${healthCheck.data.status}`);
      console.log(`   版本: ${healthCheck.data.version}`);
      console.log(`   运行时间: ${Math.floor(healthCheck.data.uptime)}秒\n`);
    } catch (error) {
      console.log(colors.red('❌ SaaS服务不可用，请先启动服务:'));
      console.log(colors.yellow('   cd /Users/qizhongzhu/zk_saas/saas && npm run dev\n'));
      process.exit(1);
    }

    // 3. 创建管理员账户数据
    console.log(colors.yellow('👥 创建管理员账户数据...'));
    
    const admins = [
      {
        username: 'super_admin',
        password: 'Admin123!@#',
        email: 'admin@paymaster.com',
        role: 'super_admin'
      },
      {
        username: 'address_approver',
        password: 'Approver123!',
        email: 'approver@paymaster.com',
        role: 'address_approver'
      },
      {
        username: 'read_only_admin',
        password: 'Readonly123!',
        email: 'readonly@paymaster.com',
        role: 'read_only_admin'
      }
    ];

    const adminData = [];
    
    for (const admin of admins) {
      const passwordHash = await bcrypt.hash(admin.password, 10);
      const adminRecord = {
        id: uuidv4(),
        username: admin.username,
        password_hash: passwordHash,
        email: admin.email,
        role: admin.role,
        status: 'active',
        login_count: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      
      adminData.push(adminRecord);
      
      console.log(colors.green(`✅ ${admin.role}:`));
      console.log(`   用户名: ${admin.username}`);
      console.log(`   密码: ${admin.password}`);
      console.log(`   邮箱: ${admin.email}`);
      console.log(`   ID: ${adminRecord.id}\n`);
    }

    // 4. 生成SQL插入语句
    console.log(colors.yellow('📄 生成数据库初始化SQL...'));
    
    const sqlStatements = [
      '-- 管理员账户初始化SQL',
      'INSERT INTO admin_users (id, username, password_hash, email, role, status, login_count, created_at, updated_at) VALUES'
    ];

    const values = adminData.map(admin => 
      `('${admin.id}', '${admin.username}', '${admin.password_hash}', '${admin.email}', '${admin.role}', '${admin.status}', ${admin.login_count}, '${admin.created_at}', '${admin.updated_at}')`
    );

    sqlStatements.push(values.join(',\n') + ';');
    sqlStatements.push('');
    sqlStatements.push('-- 设置创建者关系');
    sqlStatements.push(`UPDATE admin_users SET created_by = '${adminData[0].id}' WHERE role != 'super_admin';`);

    const sqlContent = sqlStatements.join('\n');
    
    // 保存SQL文件
    const sqlFilePath = path.join(__dirname, 'admin-init.sql');
    require('fs').writeFileSync(sqlFilePath, sqlContent);
    
    console.log(colors.green(`✅ SQL文件已生成: ${sqlFilePath}`));
    console.log(colors.cyan('\n📋 请执行以下步骤:'));
    console.log('1. 执行SQL文件初始化管理员账户:');
    console.log(colors.yellow(`   psql -d paymaster_saas -f ${sqlFilePath}`));
    console.log('\n2. 或者直接执行SQL语句:');
    console.log(colors.gray(sqlContent));

    // 5. 生成测试Token
    console.log(colors.yellow('\n🔑 生成测试Token...'));
    
    const jwtSecret = process.env.JWT_SECRET || 'your_jwt_secret_here';
    const sessionId = uuidv4();
    
    const tokenPayload = {
      adminId: adminData[0].id,
      username: adminData[0].username,
      role: adminData[0].role,
      sessionId
    };
    
    const testToken = jwt.sign(tokenPayload, jwtSecret, { expiresIn: '8h' });
    
    console.log(colors.green('✅ 超级管理员测试Token:'));
    console.log(colors.cyan(`   Token: ${testToken}`));
    console.log(`   有效期: 8小时`);
    console.log(`   使用方式: X-ADMIN-TOKEN: ${testToken}`);

    // 6. 保存配置到文件
    const bootstrapResult = {
      timestamp: new Date().toISOString(),
      network: config.blockchain.network,
      chainId: config.blockchain.chainId,
      admins: admins.map(admin => ({
        username: admin.username,
        password: admin.password,
        role: admin.role,
        id: adminData.find(a => a.username === admin.username).id
      })),
      testToken,
      sessionId,
      sqlFilePath
    };

    const resultPath = path.join(__dirname, 'bootstrap-result.json');
    require('fs').writeFileSync(resultPath, JSON.stringify(bootstrapResult, null, 2));
    
    console.log(colors.green(`\n✅ 初始化结果已保存: ${resultPath}`));

    // 7. 下一步指引
    console.log(colors.cyan('\n🎯 下一步操作:'));
    console.log('1. 执行SQL初始化管理员账户');
    console.log('2. 运行Factory合约部署:');
    console.log(colors.yellow('   node 1-admin-initialization/factory-deployment.js'));
    console.log('3. 开始B端用户E2E测试:');
    console.log(colors.yellow('   node 2-b-side-e2e/2.4-b-side-tools/full-workflow-test.js'));

    return bootstrapResult;

  } catch (error) {
    console.log(colors.red(`❌ 管理员系统初始化失败: ${error.message}`));
    console.error(error);
    process.exit(1);
  }
}

// 命令行执行
if (require.main === module) {
  bootstrapAdmin().then(() => {
    console.log(colors.green('\n🎉 管理员初始化完成！'));
    process.exit(0);
  });
}

module.exports = { bootstrapAdmin };
