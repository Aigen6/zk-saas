/**
 * 管理员E2E测试
 * 测试管理员登录、权限验证、地址审批等功能
 */
const colors = require('colors');
const { SaaSApiClient } = require('../utils/api-client');
const { getTestConfig } = require('../config/test-config');
const path = require('path');
const fs = require('fs');

class AdminE2ETest {
  constructor() {
    this.config = getTestConfig();
    this.apiClient = new SaaSApiClient();
    this.testResults = {
      startTime: Date.now(),
      adminTests: [],
      permissionTests: [],
      auditTests: []
    };
  }

  /**
   * 加载管理员测试数据
   */
  loadAdminTestData() {
    const bootstrapPath = path.join(__dirname, '../1-admin-initialization/bootstrap-result.json');
    
    if (!fs.existsSync(bootstrapPath)) {
      throw new Error('请先运行管理员初始化脚本');
    }

    return JSON.parse(fs.readFileSync(bootstrapPath, 'utf8'));
  }

  /**
   * 测试管理员登录
   */
  async testAdminLogin() {
    console.log(colors.cyan('🔐 开始管理员登录测试...\n'));

    const adminData = this.loadAdminTestData();
    
    for (const admin of adminData.admins) {
      try {
        console.log(colors.yellow(`🔑 测试 ${admin.role} 登录...`));
        
        const result = await this.apiClient.adminLogin(admin.username, admin.password);
        
        if (result.success) {
          console.log(colors.green(`✅ ${admin.role} 登录成功`));
          console.log(`   Token: ${result.data.token.substring(0, 30)}...`);
          console.log(`   过期时间: ${result.data.expiresAt}`);
          
          this.testResults.adminTests.push({
            role: admin.role,
            username: admin.username,
            loginSuccess: true,
            token: result.data.token
          });

          // 测试Token有效性
          await this.testTokenValidity(result.data.token, admin.role);

          // 登出测试
          await this.testAdminLogout();
          
        } else {
          throw new Error(result.message);
        }

      } catch (error) {
        console.log(colors.red(`❌ ${admin.role} 登录失败: ${error.message}`));
        this.testResults.adminTests.push({
          role: admin.role,
          username: admin.username,
          loginSuccess: false,
          error: error.message
        });
      }

      console.log();
    }
  }

  /**
   * 测试Token有效性
   */
  async testTokenValidity(token, role) {
    console.log(colors.yellow(`🔍 测试Token有效性 (${role})...`));

    try {
      this.apiClient.setAdminAuth(token, role);
      
      // 根据角色测试不同的接口
      let testEndpoint;
      
      switch (role) {
        case 'super_admin':
          testEndpoint = '/admin/operation-logs';
          break;
        case 'address_approver':
          testEndpoint = '/admin/collection-addresses/pending';
          break;
        case 'read_only_admin':
          testEndpoint = '/admin/audit-statistics';
          break;
        default:
          testEndpoint = '/admin/collection-addresses/pending';
      }

      const response = await this.apiClient.client.get(testEndpoint);
      
      if (response.data.success) {
        console.log(colors.green(`✅ Token有效性验证通过`));
      } else {
        throw new Error('Token验证失败');
      }

    } catch (error) {
      if (error.response?.status === 403) {
        console.log(colors.yellow(`⚠️  权限限制正常 (${role})`));
      } else {
        console.log(colors.red(`❌ Token验证失败: ${error.message}`));
        throw error;
      }
    }
  }

  /**
   * 测试管理员登出
   */
  async testAdminLogout() {
    console.log(colors.yellow('🚪 测试管理员登出...'));

    try {
      const result = await this.apiClient.adminLogout();
      
      if (result.success) {
        console.log(colors.green('✅ 管理员登出成功'));
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 管理员登出失败: ${error.message}`));
    }
  }

  /**
   * 测试权限边界
   */
  async testPermissionBoundaries() {
    console.log(colors.cyan('🛡️  开始权限边界测试...\n'));

    const adminData = this.loadAdminTestData();
    
    // 测试超级管理员权限
    await this.testSuperAdminPermissions(adminData.admins.find(a => a.role === 'super_admin'));
    
    // 测试地址审批员权限
    await this.testAddressApproverPermissions(adminData.admins.find(a => a.role === 'address_approver'));
    
    // 测试只读管理员权限
    await this.testReadOnlyAdminPermissions(adminData.admins.find(a => a.role === 'read_only_admin'));
  }

  /**
   * 测试超级管理员权限
   */
  async testSuperAdminPermissions(admin) {
    console.log(colors.yellow(`👑 测试超级管理员权限: ${admin.username}`));

    try {
      // 登录
      const loginResult = await this.apiClient.adminLogin(admin.username, admin.password);
      if (!loginResult.success) throw new Error('登录失败');

      // 测试所有管理员接口
      const endpoints = [
        { name: '查询待签名地址', url: '/admin/collection-addresses/pending', method: 'GET' },
        { name: '查询管理员日志', url: '/admin/operation-logs', method: 'GET' },
        { name: '查询审计统计', url: '/admin/audit-statistics', method: 'GET' }
      ];

      for (const endpoint of endpoints) {
        try {
          const response = await this.apiClient.client[endpoint.method.toLowerCase()](endpoint.url);
          console.log(colors.green(`   ✅ ${endpoint.name}: 访问成功`));
        } catch (error) {
          console.log(colors.red(`   ❌ ${endpoint.name}: ${error.response?.data?.message || error.message}`));
        }
      }

      await this.apiClient.adminLogout();

    } catch (error) {
      console.log(colors.red(`❌ 超级管理员权限测试失败: ${error.message}`));
    }
  }

  /**
   * 测试地址审批员权限
   */
  async testAddressApproverPermissions(admin) {
    console.log(colors.yellow(`🔐 测试地址审批员权限: ${admin.username}`));

    try {
      const loginResult = await this.apiClient.adminLogin(admin.username, admin.password);
      if (!loginResult.success) throw new Error('登录失败');

      // 应该能访问的接口
      const allowedEndpoints = [
        '/admin/collection-addresses/pending'
      ];

      // 不应该能访问的接口
      const forbiddenEndpoints = [
        '/admin/operation-logs'
      ];

      // 测试允许的接口
      for (const endpoint of allowedEndpoints) {
        try {
          await this.apiClient.client.get(endpoint);
          console.log(colors.green(`   ✅ 允许访问: ${endpoint}`));
        } catch (error) {
          console.log(colors.red(`   ❌ 应该允许但被拒绝: ${endpoint}`));
        }
      }

      // 测试禁止的接口
      for (const endpoint of forbiddenEndpoints) {
        try {
          await this.apiClient.client.get(endpoint);
          console.log(colors.red(`   ❌ 应该禁止但被允许: ${endpoint}`));
        } catch (error) {
          if (error.response?.status === 403) {
            console.log(colors.green(`   ✅ 正确拒绝访问: ${endpoint}`));
          } else {
            console.log(colors.yellow(`   ⚠️  非权限错误: ${endpoint}`));
          }
        }
      }

      await this.apiClient.adminLogout();

    } catch (error) {
      console.log(colors.red(`❌ 地址审批员权限测试失败: ${error.message}`));
    }
  }

  /**
   * 测试只读管理员权限
   */
  async testReadOnlyAdminPermissions(admin) {
    console.log(colors.yellow(`👁️  测试只读管理员权限: ${admin.username}`));

    try {
      const loginResult = await this.apiClient.adminLogin(admin.username, admin.password);
      if (!loginResult.success) throw new Error('登录失败');

      // 应该能访问的只读接口
      const readOnlyEndpoints = [
        '/admin/audit-statistics'
      ];

      // 不应该能访问的写入接口
      const writeEndpoints = [
        '/admin/operation-logs'
      ];

      // 测试只读接口
      for (const endpoint of readOnlyEndpoints) {
        try {
          await this.apiClient.client.get(endpoint);
          console.log(colors.green(`   ✅ 只读访问成功: ${endpoint}`));
        } catch (error) {
          console.log(colors.red(`   ❌ 只读访问失败: ${endpoint}`));
        }
      }

      // 测试写入接口（应该被拒绝）
      for (const endpoint of writeEndpoints) {
        try {
          await this.apiClient.client.get(endpoint);
          console.log(colors.red(`   ❌ 应该禁止但被允许: ${endpoint}`));
        } catch (error) {
          if (error.response?.status === 403) {
            console.log(colors.green(`   ✅ 正确拒绝写入: ${endpoint}`));
          }
        }
      }

      await this.apiClient.adminLogout();

    } catch (error) {
      console.log(colors.red(`❌ 只读管理员权限测试失败: ${error.message}`));
    }
  }

  /**
   * 运行完整管理员测试
   */
  async runFullAdminTest() {
    try {
      console.log(colors.cyan('🎯 开始管理员E2E测试...\n'));

      // 1. 登录测试
      await this.testAdminLogin();

      // 2. 权限测试
      await this.testPermissionBoundaries();

      // 3. 生成报告
      this.generateAdminTestReport();

    } catch (error) {
      console.log(colors.red(`❌ 管理员E2E测试失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 生成管理员测试报告
   */
  generateAdminTestReport() {
    const totalTests = this.testResults.adminTests.length;
    const successTests = this.testResults.adminTests.filter(t => t.loginSuccess).length;
    
    console.log(colors.cyan('\n📋 管理员测试报告:'));
    console.log(`   总测试数: ${totalTests}`);
    console.log(`   成功登录: ${colors.green(successTests)}`);
    console.log(`   失败登录: ${colors.red(totalTests - successTests)}`);
    console.log(`   成功率: ${(successTests / totalTests * 100).toFixed(2)}%\n`);

    // 保存报告
    const reportPath = path.join(__dirname, `admin-test-report-${Date.now()}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(this.testResults, null, 2));
    
    console.log(colors.green(`✅ 管理员测试报告已保存: ${reportPath}`));
  }
}

// 命令行执行
if (require.main === module) {
  const adminTest = new AdminE2ETest();

  adminTest.runFullAdminTest().then(() => {
    console.log(colors.green('🎉 管理员E2E测试完成！'));
    process.exit(0);
  }).catch(error => {
    console.log(colors.red(`❌ 测试失败: ${error.message}`));
    process.exit(1);
  });
}

module.exports = { AdminE2ETest };
