// src/components/auth/LoginButton.tsx
import Link from "next/link"
import { appSignOut } from "@/actions/auth"

export function LoginButton() {
  return (
    <Link href="/login">Đăng nhập</Link>
  )
}

export function LogoutButton() {
  return (
    <form action={async () => { "use server"; await appSignOut() }}>
      <button type="submit">Đăng xuất</button>
    </form>
  )
}
