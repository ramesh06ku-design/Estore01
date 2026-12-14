import { Check, Minus, PackageCheck, Plus, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/feedback/error-state';
import { Skeleton } from '@/components/feedback/skeleton';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/services/auth/auth-provider';
import { money, useCartActions, useProduct } from './storefront-data';

function MediaFrame({ src, name }: { src?: string; name: string }) { return src ? <img src={src} alt={name} className="sf-product-main-image" /> : <div className="sf-product-image-fallback"><PackageCheck className="size-16" aria-hidden="true" /><span>No product image</span></div>; }

export function ProductDetailPage() {
  const { slug } = useParams(); const navigate = useNavigate(); const product = useProduct(slug); const { sessions } = useAuth(); const actions = useCartActions(); const { notify } = useToast(); const [selectedId, setSelectedId] = useState(''); const [imageIndex, setImageIndex] = useState(0); const [quantity, setQuantity] = useState(1);
  if (product.isLoading) return <div className="sf-container sf-product-page"><Skeleton className="h-[36rem] rounded-[2rem]" /></div>;
  if (product.isError || !product.data) return <div className="sf-container sf-product-error"><ErrorState title="Product unavailable" message={product.error?.message ?? 'Product not found'} onRetry={() => void product.refetch()} /></div>;
  const p = product.data; const selected = p.variants.find(item => item._id === selectedId); const price = selected?.pricePaise ?? p.basePricePaise; const available = selected?.availableStock ?? p.availableStock; const compareAt = !selected && p.compareAtPricePaise && p.compareAtPricePaise > price ? p.compareAtPricePaise : undefined; const media = p.media ?? [];
  async function addToCart() { 
    if (actions.add.isPending) return;

if (p.productType === 'variable' && !selected) {
  notify('Please select a product option first', 'error');
  return;
}

if (quantity < 1 || quantity > available) {
  notify('Please select a valid quantity', 'error');
  return;
}
    if (!sessions.customer) { void navigate(
  `?auth=login&authNext=${encodeURIComponent(`/products/${p.slug}`)}`
); return; } try { await actions.add.mutateAsync({ productId: p._id, variantId: selected?._id, quantity }); notify('Added to cart'); } catch (error) { notify(error instanceof Error ? error.message : 'Unable to add item', 'error'); } }
  return <div className="sf-product-page sf-container"><nav className="sf-product-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/products">Products</Link><span>/</span><span aria-current="page">{p.name}</span></nav><div className="sf-product-layout"><section className="sf-product-gallery" aria-label={`${p.name} images`}><div className="sf-product-main-frame"><MediaFrame src={media[imageIndex]?.deliveryUrl} name={p.name} /></div>{media.length > 1 ? <div className="sf-product-thumbnails" role="list" aria-label="Choose product image">{media.map((item, index) => <button type="button" role="listitem" key={item._id ?? item.deliveryUrl} className={index === imageIndex ? 'sf-product-thumb is-selected' : 'sf-product-thumb'} onClick={() => setImageIndex(index)} aria-label={`View image ${index + 1}`} aria-pressed={index === imageIndex}><img src={item.deliveryUrl} alt="" /></button>)}</div> : null}</section><section className="sf-product-summary"><p className="sf-eyebrow">{p.brand ?? 'Product'}</p><h1>{p.name}</h1>{p.shortDescription ? <p className="sf-product-short-description">{p.shortDescription}</p> : null}<div className="sf-product-price-row"><strong>{money(price)}</strong>{compareAt ? <del>{money(compareAt)}</del> : null}</div><p className={available > 0 ? 'sf-product-availability is-available' : 'sf-product-availability is-unavailable'}>{available > 0 ? (available <= 10 ? `Only ${available} available` : 'In stock') : 'Currently unavailable'}</p>{p.variants.length ? <fieldset className="sf-product-options"><legend>Choose an option</legend><div>{p.variants.map(item => { const label = Object.values(item.optionValues).join(' / '); return <button type="button" key={item._id} disabled={item.availableStock <= 0} className={selectedId === item._id ? 'sf-product-option is-selected' : 'sf-product-option'} onClick={() => { setSelectedId(item._id); setQuantity(1); }} aria-pressed={selectedId === item._id}>{label}<span>{money(item.pricePaise)}</span></button>; })}</div></fieldset> : null}<div className="sf-product-purchase"><div className="sf-quantity" aria-label="Quantity"><button type="button" onClick={() => setQuantity(value => Math.max(1, value - 1))} aria-label="Decrease quantity"><Minus className="size-4" /></button><span aria-live="polite">{quantity}</span><button type="button" disabled={available <= quantity} onClick={() => setQuantity(value => Math.min(available, value + 1))} aria-label="Increase quantity"><Plus className="size-4" /></button></div><Button className="sf-button sf-button-primary sf-add-to-cart" loading={actions.add.isPending} disabled={available <= 0} onClick={() => void addToCart()}><ShoppingBag className="size-4" />{available > 0 ? 'Add to cart' : 'Unavailable'}</Button></div><div className="sf-product-trust"><p><Check className="size-4" />Server-verified price</p><p><Check className="size-4" />Stock checked at cart</p></div>{p.description ? <div className="sf-product-description"><h2>Product information</h2><p>{p.description}</p></div> : null}{p.tags?.length ? <div className="sf-product-tags" aria-label="Product tags">{p.tags.map(tag => <span key={tag}>{tag}</span>)}</div> : null}{selected?.sku ? <p className="sf-product-sku">SKU: {selected.sku}</p> : null}</section></div></div>;
}
