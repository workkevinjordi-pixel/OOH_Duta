import { Suspense } from "react";
import { StatusView } from "@/components/status-view";

export default function StatusPage(props: PageProps<"/s/[token]">) {
  return (
    <Suspense>
      <Token params={props.params} />
    </Suspense>
  );
}

async function Token({ params }: { params: PageProps<"/s/[token]">["params"] }) {
  const { token } = await params;
  return <StatusView token={token} />;
}
