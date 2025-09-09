// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

// 接口定义：全局钱包工厂
interface IGlobalWalletFactory {
    function recordNativeTokenReceived(
        address enterpriseContract,
        address wallet,
        uint256 amount,
        address from
    ) external;
}

/**
 * @title UserWallet
 * @dev 统一的用户钱包合约 - 支持EVM链上的Native Token和ERC20代币接收和企业收集合约事件通知
 */
contract UserWallet is ReentrancyGuard {
    // 钱包基本信息
    address public factory;          // 钱包工厂地址
    address public enterpriseCollector; // 企业收集合约地址
    bool private initialized;


    // 事件定义
    event WalletInitialized(
        address wallet,
        address enterpriseCollector
    );

    event NativeTokenReceived(
        address indexed from,
        uint256 amount
    );

    event TokenTransferred(
        address indexed token,
        address to,
        uint256 amount,
        address operator
    );


    modifier onlyInitialized() {
        require(initialized, "Wallet not initialized");
        _;
    }

    modifier onlyEnterpriseCollector() {
        require(msg.sender == enterpriseCollector, "Only enterprise collector");
        _;
    }

    modifier onlyFactory() {
        require(msg.sender == factory, "Only factory");
        _;
    }

    /**
     * @dev 初始化钱包（仅工厂可调用）
     */
    function initialize(
        address _factory,
        address _enterpriseCollector
    ) external {
        require(!initialized, "Already initialized");
        require(_factory != address(0), "Invalid factory");
        require(_enterpriseCollector != address(0), "Invalid collector");
        // 确保只有工厂可以初始化
        require(msg.sender == _factory, "Only factory can initialize");

        factory = _factory;
        enterpriseCollector = _enterpriseCollector;
        initialized = true;

        emit WalletInitialized(address(this), _enterpriseCollector);
    }

    /**
     * @dev 接收Native Token (ETH/BNB等)
     */
    receive() external payable onlyInitialized nonReentrant {
        if (msg.value > 0) {
            _handleNativeTokenReceived(msg.sender, msg.value);
        }
    }

    /**
     * @dev fallback函数处理Native Token接收
     */
    fallback() external payable onlyInitialized nonReentrant {
        if (msg.value > 0) {
            _handleNativeTokenReceived(msg.sender, msg.value);
        }
    }

    /**
     * @dev 处理Native Token接收
     */
    function _handleNativeTokenReceived(address from, uint256 amount) private {
        emit NativeTokenReceived(from, amount);

        // 直接记录到Factory (集中化事件)
        _recordFundsReceived(address(0), amount, from);
    }



    /**
     * @dev 记录Native Token接收事件到Factory (集中化事件记录)
     */
    function _recordFundsReceived(address token, uint256 amount, address from) private {
        // 只记录Native Token接收事件，ERC20代币通过监听代币合约的Transfer事件
        if (token == address(0)) {
            try IGlobalWalletFactory(factory).recordNativeTokenReceived(
                enterpriseCollector, // 企业合约地址
                address(this),       // 钱包地址
                amount,              // 金额
                from                 // 发送方
            ) {
                // 记录成功
            } catch {
                // 记录失败，不阻断主流程
            }
        }
    }


    /**
     * @dev 转出Token全部余额（仅企业收集合约可调用）
     */
    function transferToken(
        address token,
        address to
    ) external onlyEnterpriseCollector onlyInitialized nonReentrant {
        require(to != address(0), "Invalid recipient");

        uint256 amount;
        if (token == address(0)) {
            amount = address(this).balance;
            require(amount > 0, "No native balance");
            payable(to).transfer(amount);
        } else {
            amount = IERC20(token).balanceOf(address(this));
            require(amount > 0, "No token balance");
            _safeTransfer(token, to, amount);
        }

        emit TokenTransferred(token, to, amount, msg.sender);
    }

    /**
     * @dev 批量转出Token全部余额（仅企业收集合约可调用）
     */
    function batchTransferTokens(
        address[] calldata tokens,
        address[] calldata recipients
    ) external onlyEnterpriseCollector onlyInitialized nonReentrant {
        require(tokens.length == recipients.length, "Array length mismatch");
        
        for (uint256 i = 0; i < tokens.length; i++) {
            address token = tokens[i];
            address to = recipients[i];
            
            if (to != address(0)) {
                uint256 amount;
                if (token == address(0)) {
                    amount = address(this).balance;
                    if (amount > 0) {
                        payable(to).transfer(amount);
                        emit TokenTransferred(token, to, amount, msg.sender);
                    }
                } else {
                    amount = IERC20(token).balanceOf(address(this));
                    if (amount > 0) {
                        _safeTransfer(token, to, amount);
                        emit TokenTransferred(token, to, amount, msg.sender);
                    }
                }
            }
        }
    }




    /**
     * @dev 安全转账函数 - 兼容TRON USDT等没有返回值的代币
     */
    function _safeTransfer(address token, address to, uint256 amount) private {
        // 使用低级调用来处理没有返回值的代币合约
        bytes memory data = abi.encodeWithSelector(0xa9059cbb, to, amount); // transfer(address,uint256)
        
        (bool success, bytes memory returndata) = token.call(data);
        
        // 检查调用是否成功
        require(success, "Token transfer failed");
        
        // 如果有返回数据，检查返回值是否为true
        if (returndata.length > 0) {
            require(abi.decode(returndata, (bool)), "Token transfer returned false");
        }
        // 如果没有返回数据（如TRON USDT），只要调用成功就认为转账成功
    }

    /**
     * @dev 紧急提取功能（仅企业收集合约，用于紧急情况下的资金救援）
     */
    function emergencyWithdraw(address token, address to) external onlyEnterpriseCollector {
        require(to != address(0), "Invalid recipient");
        
        uint256 amount;
        if (token == address(0)) {
            amount = address(this).balance;
            require(amount > 0, "No native balance");
            payable(to).transfer(amount);
        } else {
            amount = IERC20(token).balanceOf(address(this));
            require(amount > 0, "No token balance");
            _safeTransfer(token, to, amount);
        }
        
        emit TokenTransferred(token, to, amount, msg.sender);
    }
}
