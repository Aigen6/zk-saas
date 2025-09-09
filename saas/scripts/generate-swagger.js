#!/usr/bin/env node

/**
 * 生成Swagger文档脚本
 * 扫描控制器和路由文件，生成完整的API文档
 */

const fs = require('fs');
const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');

// Swagger配置
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Paymaster SaaS API',
      version: '1.0.0',
      description: 'Paymaster隐私收付款系统 SaaS API文档',
      contact: {
        name: 'ZKPay Team',
        email: 'support@paymaster.com',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000/api',
        description: '本地开发环境',
      },
      {
        url: 'https://payment.zkpay.network/api',
        description: '生产环境',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Paymaster-ApiKey',
          description: 'API密钥认证',
        },
        SignatureAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Paymaster-Signature',
          description: 'RSA数字签名认证',
        },
        AdminAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Admin-Token',
          description: '管理员Token认证',
        },
      },
      schemas: {
        ApiResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              description: '请求是否成功',
            },
            data: {
              type: 'object',
              description: '响应数据',
            },
            message: {
              type: 'string',
              description: '响应消息',
            },
            timestamp: {
              type: 'integer',
              description: '响应时间戳（毫秒）',
            },
          },
          required: ['success', 'message', 'timestamp'],
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
            },
            errorCode: {
              type: 'integer',
              description: '错误码',
            },
            message: {
              type: 'string',
              description: '错误消息',
            },
            timestamp: {
              type: 'integer',
              description: '响应时间戳（毫秒）',
            },
          },
          required: ['success', 'message', 'timestamp'],
        },
      },
    },
    tags: [
      {
        name: '企业管理',
        description: '企业注册和管理接口',
      },
      {
        name: '配置管理',
        description: '系统配置和参数设置接口',
      },
      {
        name: '业务接口',
        description: '核心业务功能接口',
      },
      {
        name: '查询接口',
        description: '数据查询和状态查询接口',
      },
      {
        name: '管理员接口',
        description: '管理员认证和管理功能接口',
      },
      {
        name: '系统接口',
        description: '系统健康检查和信息接口',
      },
    ],
  },
  apis: [
    path.join(__dirname, '../src/controllers/*.ts'),
    path.join(__dirname, '../src/routes/*.ts'),
    path.join(__dirname, '../dist/controllers/*.js'),
    path.join(__dirname, '../dist/routes/*.js'),
  ],
};

try {
  console.log('🔍 扫描API文档注释...');
  console.log('扫描路径:', swaggerOptions.apis);
  
  // 生成Swagger规范
  const specs = swaggerJsdoc(swaggerOptions);
  
  console.log('📊 生成统计:');
  console.log(`- 发现的路径数量: ${Object.keys(specs.paths || {}).length}`);
  console.log(`- 组件数量: ${Object.keys(specs.components?.schemas || {}).length}`);
  console.log(`- 标签数量: ${specs.tags?.length || 0}`);
  
  // 写入文件
  const outputPath = path.join(__dirname, '../swagger.json');
  fs.writeFileSync(outputPath, JSON.stringify(specs, null, 2));
  
  console.log('✅ Swagger文档生成成功!');
  console.log(`📄 输出文件: ${outputPath}`);
  console.log('🌐 本地访问: http://localhost:3000/api/docs');
  
} catch (error) {
  console.error('❌ 生成Swagger文档失败:', error.message);
  process.exit(1);
}
