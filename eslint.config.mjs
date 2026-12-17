import nextCore from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextCore,
  ...nextTs,
  {
    ignores: ["drizzle/**", "data/**", "coverage/**", "next-env.d.ts"],
  },
];

export default config;
