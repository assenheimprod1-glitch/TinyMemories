import { MemoryDetails } from "@/features/memories/details";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <MemoryDetails id={(await params).id} />; }