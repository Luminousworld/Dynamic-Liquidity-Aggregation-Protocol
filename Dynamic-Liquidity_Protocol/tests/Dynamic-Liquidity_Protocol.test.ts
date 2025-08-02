import { describe, it, expect, beforeEach } from 'vitest';
import { Clarinet, Tx, Chain, Account, types } from '@hirosystems/clarinet-js';

describe('Dynamic Liquidity Aggregation Protocol Tests', () => {
  let chain;
  let accounts;
  let deployer;
  let user1;
  let user2;
  const contractName = 'dynamic-liquidity-protocol';

  beforeEach(() => {
    const clarinet = new Clarinet();
    chain = clarinet.createEmulatedStacksBlockchain();
    accounts = chain.getAccounts();
    deployer = accounts.get('deployer');
    user1 = accounts.get('wallet_1');
    user2 = accounts.get('wallet_2');
  });

  describe('Pool Management', () => {
    it('should create a new pool successfully', () => {
      const tokenX = `${deployer.address}.token-x`;
      const tokenY = `${deployer.address}.token-y`;
      
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-pool',
          [
            types.principal(tokenX),
            types.principal(tokenY),
            types.uint(1000),
            types.uint(2000),
            types.uint(30) // 0.3% fee
          ],
          deployer.address
        )
      ]);

      expect(block.receipts).toHaveLength(1);
      expect(block.receipts[0].result).toEqual(types.ok(types.uint(1)));
    });

    it('should fail to create pool if not owner', () => {
      const tokenX = `${deployer.address}.token-x`;
      const tokenY = `${deployer.address}.token-y`;
      
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-pool',
          [
            types.principal(tokenX),
            types.principal(tokenY),
            types.uint(1000),
            types.uint(2000),
            types.uint(30)
          ],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.err(types.uint(100))); // err-owner-only
    });

    it('should add liquidity to existing pool', () => {
      // First create a pool
      const tokenX = `${deployer.address}.token-x`;
      const tokenY = `${deployer.address}.token-y`;
      
      chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-pool',
          [
            types.principal(tokenX),
            types.principal(tokenY),
            types.uint(1000),
            types.uint(2000),
            types.uint(30)
          ],
          deployer.address
        )
      ]);

      // Then add liquidity
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'add-liquidity',
          [
            types.uint(1), // pool-id
            types.uint(100),
            types.uint(200),
            types.uint(1) // min-shares
          ],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.ok(types.uint(200000)));
    });

    it('should remove liquidity from pool', () => {
      // Create pool and add liquidity first
      const tokenX = `${deployer.address}.token-x`;
      const tokenY = `${deployer.address}.token-y`;
      
      chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-pool',
          [
            types.principal(tokenX),
            types.principal(tokenY),
            types.uint(1000),
            types.uint(2000),
            types.uint(30)
          ],
          deployer.address
        )
      ]);

      // Remove liquidity
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'remove-liquidity',
          [
            types.uint(1), // pool-id
            types.uint(1000000), // shares to remove
            types.uint(1), // min-x
            types.uint(1)  // min-y
          ],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result.expectOk()).toBeTruthy();
    });
  });

  describe('Route Management', () => {
    it('should create a new route', () => {
      const poolsList = [types.uint(1), types.uint(2)];
      const tokensList = [
        types.principal(`${deployer.address}.token-a`),
        types.principal(`${deployer.address}.token-b`),
        types.principal(`${deployer.address}.token-c`)
      ];

      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-route',
          [
            types.list(poolsList),
            types.list(tokensList),
            types.uint(5000) // gas estimate
          ],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.ok(types.uint(1)));
    });

    it('should find best route (simplified)', () => {
      const tokenIn = `${deployer.address}.token-x`;
      const tokenOut = `${deployer.address}.token-y`;

      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'find-best-route',
          [
            types.principal(tokenIn),
            types.principal(tokenOut),
            types.uint(1000)
          ],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.ok(types.uint(1)));
    });
  });

  describe('Administrative Functions', () => {
    it('should set protocol fee', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'set-protocol-fee',
          [types.uint(50)], // 0.5%
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.ok(types.bool(true)));
    });

    it('should toggle emergency pause', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'toggle-emergency-pause',
          [],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.ok(types.bool(true)));
    });

    it('should authorize router', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'authorize-router',
          [types.principal(user1.address)],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.ok(types.bool(true)));
    });

    it('should deauthorize router', () => {
      // First authorize
      chain.mineBlock([
        Tx.contractCall(
          contractName,
          'authorize-router',
          [types.principal(user1.address)],
          deployer.address
        )
      ]);

      // Then deauthorize
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'deauthorize-router',
          [types.principal(user1.address)],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.ok(types.bool(true)));
    });
  });

  describe('Read-Only Functions', () => {
    beforeEach(() => {
      // Create a test pool for read-only tests
      const tokenX = `${deployer.address}.token-x`;
      const tokenY = `${deployer.address}.token-y`;
      
      chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-pool',
          [
            types.principal(tokenX),
            types.principal(tokenY),
            types.uint(1000),
            types.uint(2000),
            types.uint(30)
          ],
          deployer.address
        )
      ]);
    });

    it('should get pool info', () => {
      const poolInfo = chain.callReadOnlyFn(
        contractName,
        'get-pool-info',
        [types.uint(1)],
        deployer.address
      );

      expect(poolInfo.result.expectSome()).toBeTruthy();
    });

    it('should get user position', () => {
      const userPosition = chain.callReadOnlyFn(
        contractName,
        'get-user-position',
        [types.principal(deployer.address), types.uint(1)],
        deployer.address
      );

      expect(userPosition.result.expectSome()).toBeTruthy();
    });

    it('should get pool price', () => {
      const poolPrice = chain.callReadOnlyFn(
        contractName,
        'get-pool-price',
        [types.uint(1)],
        deployer.address
      );

      expect(poolPrice.result).toEqual(types.ok(types.uint(2000000)));
    });

    it('should get total liquidity', () => {
      const totalLiquidity = chain.callReadOnlyFn(
        contractName,
        'get-total-liquidity',
        [types.uint(1)],
        deployer.address
      );

      expect(totalLiquidity.result).toEqual(types.ok(types.uint(2000000)));
    });

    it('should check if router is authorized', () => {
      const isAuthorized = chain.callReadOnlyFn(
        contractName,
        'is-router-authorized',
        [types.principal(user1.address)],
        deployer.address
      );

      expect(isAuthorized.result).toEqual(types.bool(false));
    });

    it('should calculate output amount', () => {
      const outputAmount = chain.callReadOnlyFn(
        contractName,
        'calculate-output-amount',
        [types.uint(1), types.uint(100)],
        deployer.address
      );

      expect(outputAmount.result.expectOk()).toBeTruthy();
    });
  });

  describe('Trading Functions', () => {
    beforeEach(() => {
      // Setup pools and routes for trading tests
      const tokenX = `${deployer.address}.token-x`;
      const tokenY = `${deployer.address}.token-y`;
      
      chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-pool',
          [
            types.principal(tokenX),
            types.principal(tokenY),
            types.uint(10000),
            types.uint(20000),
            types.uint(30)
          ],
          deployer.address
        )
      ]);

      // Create a route
      chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-route',
          [
            types.list([types.uint(1)]),
            types.list([types.principal(tokenX), types.principal(tokenY)]),
            types.uint(5000)
          ],
          deployer.address
        )
      ]);
    });

    it('should execute swap with valid route', () => {
      const tokenIn = `${deployer.address}.token-x`;
      const tokenOut = `${deployer.address}.token-y`;

      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'swap-exact-tokens-for-tokens',
          [
            types.uint(100), // amount-in
            types.uint(1),   // min-amount-out
            types.uint(1),   // route-id
            types.principal(tokenIn),
            types.principal(tokenOut)
          ],
          user1.address
        )
      ]);

      expect(block.receipts[0].result.expectOk()).toBeTruthy();
    });
  });

  describe('Liquidity Provider Management', () => {
    it('should register liquidity provider', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'register-liquidity-provider',
          [
            types.uint(1),
            types.principal(user1.address),
            types.uint(100)
          ],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.ok(types.bool(true)));
    });
  });

  describe('Error Handling', () => {
    it('should fail when adding liquidity with insufficient reserves', () => {
      // Create pool first
      const tokenX = `${deployer.address}.token-x`;
      const tokenY = `${deployer.address}.token-y`;
      
      chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-pool',
          [
            types.principal(tokenX),
            types.principal(tokenY),
            types.uint(100),
            types.uint(200),
            types.uint(30)
          ],
          deployer.address
        )
      ]);

      // Try to add liquidity with very high min-shares requirement
      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'add-liquidity',
          [
            types.uint(1),
            types.uint(10),
            types.uint(20),
            types.uint(999999) // unrealistic min-shares
          ],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.err(types.uint(103))); // err-slippage-exceeded
    });

    it('should fail when removing more liquidity than available', () => {
      const tokenX = `${deployer.address}.token-x`;
      const tokenY = `${deployer.address}.token-y`;
      
      chain.mineBlock([
        Tx.contractCall(
          contractName,
          'create-pool',
          [
            types.principal(tokenX),
            types.principal(tokenY),
            types.uint(1000),
            types.uint(2000),
            types.uint(30)
          ],
          deployer.address
        )
      ]);

      const block = chain.mineBlock([
        Tx.contractCall(
          contractName,
          'remove-liquidity',
          [
            types.uint(1),
            types.uint(999999999), // More shares than available
            types.uint(1),
            types.uint(1)
          ],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toEqual(types.err(types.uint(102))); // err-insufficient-liquidity
    });
  });
});