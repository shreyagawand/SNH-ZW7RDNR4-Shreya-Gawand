import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  ...next,
  ...ts,
  { ignores: [".next/**", ".next-e2e/**", "node_modules/**", "test-results/**", "next-env.d.ts", "supabase/**"] },
];

export default config;
