import { Suspense } from "react";
import { SignupFlow } from "@/components/signup-flow";

export default function Daftar() {
  return (
    <Suspense>
      <SignupFlow />
    </Suspense>
  );
}
