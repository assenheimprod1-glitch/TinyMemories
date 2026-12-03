"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function Page() {
  const router = useRouter();
  useEffect(() => { router.replace(sessionStorage.getItem("tm-invite") ? "/invite" : "/"); }, [router]);
  return null;
}