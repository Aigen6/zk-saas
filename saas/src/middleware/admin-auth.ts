/**
 * 管理员认证中间件
 * 处理管理员Token验证和权限检查
 */
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AdminUser, AdminSession } from '../models';
import { createLogger } from '../utils/logger';
import config from '../config';

const logger = createLogger('AdminAuth');

interface AdminTokenPayload {
  adminId: string;
  username: string;
  role: string;
  sessionId: string;
}

/**
 * 管理员Token验证中间件
 */
export const authenticateAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.header('X-ADMIN-TOKEN');
    const role = req.header('X-ADMIN-ROLE');

    if (!token) {
      return res.status(401).json({
        success: false,
        errorCode: 40101,
        message: '缺少管理员认证Token',
        timestamp: Date.now()
      });
    }

    // 验证JWT Token
    let payload: AdminTokenPayload;
    try {
      payload = jwt.verify(token, config.jwtSecret) as AdminTokenPayload;
    } catch (jwtError) {
      logger.warn('管理员Token验证失败', { token: token.substring(0, 20) + '...', error: jwtError });
      return res.status(401).json({
        success: false,
        errorCode: 40102,
        message: '管理员Token无效或已过期',
        timestamp: Date.now()
      });
    }

    // 验证会话是否存在且有效
    const session = await AdminSession.findOne({
      where: {
        id: payload.sessionId,
        adminId: payload.adminId,
        token,
        isActive: true,
        expiresAt: {
          [require('sequelize').Op.gt]: new Date()
        }
      }
    });

    if (!session) {
      return res.status(401).json({
        success: false,
        errorCode: 40102,
        message: '管理员Token无效或已过期',
        timestamp: Date.now()
      });
    }

    // 获取管理员信息
    const admin = await AdminUser.findOne({
      where: {
        id: payload.adminId,
        status: 'active'
      },
      attributes: ['id', 'username', 'email', 'role', 'status']
    });

    if (!admin) {
      return res.status(401).json({
        success: false,
        errorCode: 40102,
        message: '管理员账户不存在或已被禁用',
        timestamp: Date.now()
      });
    }

    // 验证角色一致性
    if (role && admin.role !== role) {
      logger.warn('管理员角色不匹配', { 
        adminId: admin.id, 
        tokenRole: role, 
        actualRole: admin.role 
      });
      return res.status(403).json({
        success: false,
        errorCode: 40301,
        message: '权限验证失败',
        timestamp: Date.now()
      });
    }

    // 更新会话最后访问时间
    await session.update({
      lastAccessAt: new Date()
    });

    // 将管理员信息添加到请求对象
    (req as any).admin = admin;
    (req as any).session = session;

    next();
  } catch (error) {
    logger.error('管理员认证中间件错误', error);
    res.status(500).json({
      success: false,
      errorCode: 30001,
      message: '认证服务异常',
      timestamp: Date.now()
    });
  }
};

/**
 * 管理员权限检查中间件
 */
export const requireAdminRole = (requiredRoles: string | string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const admin = (req as any).admin;
    
    if (!admin) {
      return res.status(401).json({
        success: false,
        errorCode: 40101,
        message: '未认证的管理员',
        timestamp: Date.now()
      });
    }

    const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
    
    // super_admin 拥有所有权限
    if (admin.role === 'super_admin' || roles.includes(admin.role)) {
      return next();
    }

    const roleNames = {
      'super_admin': '超级管理员',
      'address_approver': '地址审批员',
      'read_only_admin': '只读管理员'
    };

    const requiredRoleNames = roles.map(role => roleNames[role as keyof typeof roleNames] || role).join('或');

    return res.status(403).json({
      success: false,
      errorCode: 40301,
      message: `权限不足，需要${requiredRoleNames}权限`,
      timestamp: Date.now()
    });
  };
};

/**
 * 管理员登录
 */
export const adminLogin = async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        errorCode: 10001,
        message: '用户名和密码不能为空',
        timestamp: Date.now()
      });
    }

    // 查找管理员
    const admin = await AdminUser.findOne({
      where: { username, status: 'active' }
    });

    if (!admin) {
      logger.warn('管理员登录失败：用户不存在', { username });
      return res.status(401).json({
        success: false,
        errorCode: 40102,
        message: '用户名或密码错误',
        timestamp: Date.now()
      });
    }

    // 验证密码
    const bcrypt = require('bcryptjs');
    const isValidPassword = await bcrypt.compare(password, admin.passwordHash);

    if (!isValidPassword) {
      logger.warn('管理员登录失败：密码错误', { username, adminId: admin.id });
      return res.status(401).json({
        success: false,
        errorCode: 40102,
        message: '用户名或密码错误',
        timestamp: Date.now()
      });
    }

    // 生成会话
    const sessionId = require('uuid').v4();
    const tokenPayload: AdminTokenPayload = {
      adminId: admin.id,
      username: admin.username,
      role: admin.role,
      sessionId
    };

    const token = jwt.sign(tokenPayload, config.jwtSecret, { expiresIn: '8h' });
    const refreshToken = jwt.sign({ sessionId }, config.jwtSecret, { expiresIn: '7d' });

    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 8);

    const refreshExpiresAt = new Date();
    refreshExpiresAt.setDate(refreshExpiresAt.getDate() + 7);

    // 创建会话记录
    await AdminSession.create({
      id: sessionId,
      adminId: admin.id,
      token,
      refreshToken,
      ipAddress: req.ip || req.connection.remoteAddress || 'unknown',
      userAgent: req.get('User-Agent') || 'unknown',
      expiresAt,
      refreshExpiresAt,
      isActive: true,
      lastAccessAt: new Date()
    });

    // 更新登录统计
    await admin.update({
      lastLoginAt: new Date(),
      loginCount: admin.loginCount + 1
    });

    logger.info('管理员登录成功', { 
      adminId: admin.id, 
      username: admin.username, 
      role: admin.role 
    });

    res.json({
      success: true,
      data: {
        token,
        refreshToken,
        expiresAt: expiresAt.toISOString(),
        admin: {
          id: admin.id,
          username: admin.username,
          email: admin.email,
          role: admin.role
        }
      },
      message: '登录成功',
      timestamp: Date.now()
    });
  } catch (error) {
    logger.error('管理员登录异常', error);
    res.status(500).json({
      success: false,
      errorCode: 30001,
      message: '登录服务异常',
      timestamp: Date.now()
    });
  }
};

/**
 * 管理员登出
 */
export const adminLogout = async (req: Request, res: Response) => {
  try {
    const session = (req as any).session;
    
    if (session) {
      await session.update({ isActive: false });
      logger.info('管理员登出成功', { sessionId: session.id });
    }

    res.json({
      success: true,
      message: '登出成功',
      timestamp: Date.now()
    });
  } catch (error) {
    logger.error('管理员登出异常', error);
    res.status(500).json({
      success: false,
      errorCode: 30001,
      message: '登出服务异常',
      timestamp: Date.now()
    });
  }
};

export default {
  authenticateAdmin,
  requireAdminRole,
  adminLogin,
  adminLogout
};
