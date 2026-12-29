import { notFound } from 'next/navigation'
import Renderer from './Renderer'

export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound()
  return <Renderer />
}
