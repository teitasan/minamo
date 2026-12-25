import { defineConfig } from 'vitest/config';

// 生き物を何分ぶんも動かすテストが多い。速さは見ていないので、ほかの作業と重なっても時間切れにならないよう、長めに待つ
export default defineConfig({ test: { testTimeout: 60_000 } });
