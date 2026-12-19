// Kept for existing imports. The shared button is components/Button.tsx.
import Button from './Button';

export default function PrimaryButton({ variant, ...rest }: { label: string; onPress: () => void; disabled?: boolean; loading?: boolean; variant?: 'solid' | 'outline' }) {
  return <Button variant={variant ?? 'solid'} {...rest} />;
}
