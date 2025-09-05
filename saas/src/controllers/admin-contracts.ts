/**
 * SaaS管理端合约管理控制器
 * 仅供SaaS管理员使用，管理Factory和Enterprise合约
 */
import { Request, Response } from 'express';
import { factoryDeploymentService } from '../services/factory-deployment';
import { enterpriseDeploymentService } from '../services/enterprise-deployment';
import { GlobalContract, EnterpriseContract } from '../models/contracts';
import { createLogger } from '../utils/logger';
import { ErrorCode, ApiResponse } from '../types';

const logger = createLogger('AdminContracts');

export class AdminContractsController {
  /**
   * 部署Factory合约到指定链
   */
  static async deployFactory(req: Request, res: Response) {
    try {
      const { chainId, masterOperatorAddress } = req.body;

      if (!chainId) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '链ID不能为空',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      logger.info(`SaaS管理员请求在链 ${chainId} 上部署Factory合约`);

      const result = await factoryDeploymentService.deployFactory(chainId, masterOperatorAddress);

      res.json({
        success: true,
        data: {
          chainId,
          factoryAddress: result.factoryAddress,
          deploymentTxHash: result.deploymentTxHash,
          deployedAt: result.deployedAt.toISOString(),
          masterOperatorAddress: masterOperatorAddress || 'deployer'
        },
        message: 'Factory合约部署成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('Factory合约部署失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: error instanceof Error ? error.message : '部署失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 批量部署Factory到多条链
   */
  static async batchDeployFactory(req: Request, res: Response) {
    try {
      const { chainIds, masterOperatorAddress } = req.body;

      if (!Array.isArray(chainIds) || chainIds.length === 0) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '链ID列表不能为空',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      logger.info(`SaaS管理员请求批量部署Factory到 ${chainIds.length} 条链`);

      const results = await factoryDeploymentService.deployFactoryToMultipleChains(
        chainIds, 
        masterOperatorAddress
      );

      const responseData = {
        totalChains: chainIds.length,
        successCount: Array.from(results.values()).filter(r => r.success).length,
        results: Object.fromEntries(results)
      };

      res.json({
        success: true,
        data: responseData,
        message: `批量部署完成，成功 ${responseData.successCount}/${responseData.totalChains} 条链`,
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('批量部署Factory失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: error instanceof Error ? error.message : '批量部署失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 获取所有Factory合约状态
   */
  static async getFactoryStatus(req: Request, res: Response) {
    try {
      const statusMap = await factoryDeploymentService.getAllFactoryStatus();

      res.json({
        success: true,
        data: {
          factories: Object.fromEntries(statusMap),
          totalChains: statusMap.size,
          activeFactories: Array.from(statusMap.values()).filter(s => s.isValid).length
        },
        message: '获取Factory状态成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('获取Factory状态失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '获取状态失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 验证指定链的Factory合约
   */
  static async verifyFactory(req: Request, res: Response) {
    try {
      const { chainId } = req.params;

      const verification = await factoryDeploymentService.verifyFactory(chainId);

      res.json({
        success: true,
        data: {
          chainId,
          ...verification
        },
        message: verification.isValid ? 'Factory合约验证成功' : 'Factory合约验证失败',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('验证Factory失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '验证失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 更新Factory的masterOperator
   */
  static async updateMasterOperator(req: Request, res: Response) {
    try {
      const { chainId } = req.params;
      const { newOperatorAddress } = req.body;

      if (!newOperatorAddress) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '新操作员地址不能为空',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      await factoryDeploymentService.updateMasterOperator(chainId, newOperatorAddress);

      res.json({
        success: true,
        data: {
          chainId,
          newOperatorAddress
        },
        message: 'MasterOperator更新成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('更新MasterOperator失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: error instanceof Error ? error.message : '更新失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 为企业部署合约
   */
  static async deployEnterpriseContract(req: Request, res: Response) {
    try {
      const { enterpriseId, chainId, operatorAddress, treasuryAddress } = req.body;

      if (!enterpriseId || !chainId) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '企业ID和链ID不能为空',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      logger.info(`为企业 ${enterpriseId} 在链 ${chainId} 上部署合约`);

      const result = await enterpriseDeploymentService.deployEnterpriseContract({
        enterpriseId,
        chainId,
        operatorAddress,
        treasuryAddress
      });

      res.json({
        success: true,
        data: {
          enterpriseId,
          chainId,
          contractAddress: result.contractAddress,
          operatorAddress: result.operatorAddress,
          deploymentTxHash: result.deploymentTxHash,
          deployedAt: result.deployedAt.toISOString()
        },
        message: '企业合约部署成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('企业合约部署失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: error instanceof Error ? error.message : '部署失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 为企业在多条链上部署合约
   */
  static async batchDeployEnterpriseContract(req: Request, res: Response) {
    try {
      const { enterpriseId, chainIds, operatorAddress } = req.body;

      if (!enterpriseId || !Array.isArray(chainIds) || chainIds.length === 0) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '企业ID和链ID列表不能为空',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      logger.info(`为企业 ${enterpriseId} 批量部署到 ${chainIds.length} 条链`);

      const results = await enterpriseDeploymentService.deployEnterpriseToMultipleChains(
        enterpriseId,
        chainIds,
        operatorAddress
      );

      const responseData = {
        enterpriseId,
        totalChains: chainIds.length,
        successCount: Array.from(results.values()).filter(r => r.success).length,
        results: Object.fromEntries(results)
      };

      res.json({
        success: true,
        data: responseData,
        message: `企业合约批量部署完成，成功 ${responseData.successCount}/${responseData.totalChains} 条链`,
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('企业合约批量部署失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: error instanceof Error ? error.message : '批量部署失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 获取企业合约状态
   */
  static async getEnterpriseContractStatus(req: Request, res: Response) {
    try {
      const { enterpriseId } = req.params;
      const { chainId } = req.query;

      if (chainId) {
        // 获取指定链的合约状态
        const status = await enterpriseDeploymentService.verifyEnterpriseContract(
          enterpriseId, 
          chainId as string
        );

        res.json({
          success: true,
          data: {
            enterpriseId,
            chainId,
            ...status
          },
          message: '获取企业合约状态成功',
          timestamp: Date.now(),
        } as ApiResponse);

      } else {
        // 获取所有链的合约状态
        const statusMap = await enterpriseDeploymentService.getEnterpriseAllChainsStatus(enterpriseId);

        res.json({
          success: true,
          data: {
            enterpriseId,
            contracts: Object.fromEntries(statusMap),
            totalChains: statusMap.size,
            activeContracts: Array.from(statusMap.values()).filter(s => s.isValid).length
          },
          message: '获取企业合约状态成功',
          timestamp: Date.now(),
        } as ApiResponse);
      }

    } catch (error) {
      logger.error('获取企业合约状态失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '获取状态失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 获取全局合约概览
   */
  static async getContractsOverview(req: Request, res: Response) {
    try {
      // 获取Factory合约统计
      const factoryContracts = await GlobalContract.findAll({
        where: { contractType: 'wallet_factory' },
        order: [['createdAt', 'DESC']]
      });

      // 获取企业合约统计
      const enterpriseContracts = await EnterpriseContract.findAll({
        order: [['createdAt', 'DESC']]
      });

      // 按链ID统计
      const chainStats = new Map<string, any>();
      
      factoryContracts.forEach(contract => {
        if (!chainStats.has(contract.chainId)) {
          chainStats.set(contract.chainId, {
            chainId: contract.chainId,
            factoryCount: 0,
            enterpriseCount: 0,
            activeFactory: null
          });
        }
        
        const stats = chainStats.get(contract.chainId)!;
        stats.factoryCount++;
        
        if (contract.status === 'active') {
          stats.activeFactory = contract.contractAddress;
        }
      });

      enterpriseContracts.forEach(contract => {
        if (!chainStats.has(contract.chainId)) {
          chainStats.set(contract.chainId, {
            chainId: contract.chainId,
            factoryCount: 0,
            enterpriseCount: 0,
            activeFactory: null
          });
        }
        
        chainStats.get(contract.chainId)!.enterpriseCount++;
      });

      res.json({
        success: true,
        data: {
          summary: {
            totalFactories: factoryContracts.length,
            activeFactories: factoryContracts.filter(c => c.status === 'active').length,
            totalEnterprises: enterpriseContracts.length,
            activeEnterprises: enterpriseContracts.filter(c => c.status === 'active').length,
            supportedChains: chainStats.size
          },
          chainStats: Object.fromEntries(chainStats),
          recentDeployments: {
            factories: factoryContracts.slice(0, 5).map(c => ({
              chainId: c.chainId,
              address: c.contractAddress,
              status: c.status,
              deployedAt: c.deployedAt.toISOString()
            })),
            enterprises: enterpriseContracts.slice(0, 10).map(c => ({
              enterpriseId: c.enterpriseId,
              chainId: c.chainId,
              address: c.collectorContract,
              status: c.status,
              deployedAt: c.deployedAt.toISOString()
            }))
          }
        },
        message: '获取合约概览成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('获取合约概览失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '获取概览失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }
}

export default AdminContractsController;
