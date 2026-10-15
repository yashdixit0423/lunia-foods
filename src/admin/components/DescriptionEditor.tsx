import '@/styles/description.css';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFieldArray, useWatch, type UseFormReturn } from 'react-hook-form';
import {
  ACCEPTED_IMAGE_TYPES,
  MAX_BLOCKS,
  MAX_IMAGE_BLOCKS,
  MAX_TEXT_CHARS,
  descriptionImagePrefix,
} from '@/lib/catalog/description-blocks';
import { renderDescriptionMarkdown } from '@/lib/content/markdown';
import { errorMessage, sb } from '../supabase';
import {
  BUCKET,
  checkImageFile,
  imageUrl,
  prepareImage,
  removeFiles,
  uploadWithProgress,
} from '../storage';
import { Button, TextArea, TextInput, useConfirm, useToast } from '../ui';
import type { EditorBlock, FormIn, FormOut } from '../pages/product-form';

/** Tracks files uploaded in this editing session, so abandoned ones can be deleted. */
export interface UploadSession {
  /** A file finished uploading in this session (not saved yet). */
  uploaded(path: string): void;
  /** The block using this file was removed: delete now if it was never saved. */
  discard(path: string): Promise<void>;
  /** Paths the editor must never flag as unused (saved + in the form + uploading). */
  inUse(): Set<string>;
}

interface UploadState {
  /** 0–1 while uploading; undefined when idle. */
  progress?: number | undefined;
  error?: string | undefined;
  preview?: string | undefined;
}

const newUid = () => crypto.randomUUID();
export const textBlock = (markdown = ''): EditorBlock => ({
  uid: newUid(),
  type: 'text',
  markdown,
});
const imageBlock = (): EditorBlock => ({
  uid: newUid(),
  type: 'image',
  path: '',
  alt: '',
  caption: '',
  width: 1,
  height: 1,
  layout: 'full',
});

const kind = (b: EditorBlock | undefined) => (b?.type === 'image' ? 'image' : 'text');

export function DescriptionEditor({
  form,
  productId,
  session,
}: {
  form: UseFormReturn<FormIn, unknown, FormOut>;
  productId: string | null;
  session: UploadSession;
}) {
  const { control, register, getValues, setValue, formState } = form;
  const blocks = useFieldArray({ control, name: 'description_blocks' });
  const watched = useWatch({ control, name: 'description_blocks' });
  const values = useMemo(() => watched ?? [], [watched]);
  const [uploads, setUploads] = useState<Record<string, UploadState>>({});
  const [showPreview, setShowPreview] = useState(false);
  const confirm = useConfirm();
  const listId = useId();
  const imageCount = values.filter((b) => b.type === 'image').length;
  const blockErrors = formState.errors.description_blocks;
  const listError =
    blockErrors && !Array.isArray(blockErrors)
      ? (blockErrors.root?.message ?? blockErrors.message)
      : undefined;

  const patchUpload = (uid: string, next: UploadState | null) =>
    setUploads((all) =>
      next
        ? { ...all, [uid]: { ...all[uid], ...next } }
        : Object.fromEntries(Object.entries(all).filter(([k]) => k !== uid)),
    );

  // Focus is applied after React commits the added/moved/removed block, not in the same frame.
  const pendingFocus = useRef<(() => HTMLElement | null) | null>(null);
  useEffect(() => {
    const target = pendingFocus.current?.();
    if (!target) return; // not rendered yet: try again after the next commit
    pendingFocus.current = null;
    target.focus();
  }, [blocks.fields, values]);
  const q = <T extends HTMLElement = HTMLElement>(selector: string) =>
    document.querySelector<T>(selector);

  const add = (block: EditorBlock) => {
    pendingFocus.current = () =>
      q(
        `[data-block-uid="${block.uid}"] textarea, [data-block-uid="${block.uid}"] input[type="file"]`,
      );
    blocks.append(block, { shouldFocus: false });
  };

  const move = (i: number, dir: -1 | 1) => {
    const uid = values[i]?.uid;
    // Keep focus on the control the admin pressed; if it is now disabled (top/bottom), use the other.
    pendingFocus.current = () => {
      const same = q<HTMLButtonElement>(`[data-move="${uid}:${dir}"]`);
      return same && !same.disabled ? same : q(`[data-move="${uid}:${-dir}"]`);
    };
    blocks.move(i, i + dir);
  };

  const remove = async (i: number) => {
    const b = values[i];
    const { ok } = await confirm({
      title: `Remove ${kind(b)} block ${i + 1}?`,
      body:
        b?.type === 'image'
          ? 'The image is deleted from storage when you save (or straight away if it was never saved).'
          : 'Its text will be lost.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    if (b?.type === 'image' && b.path) await session.discard(b.path);
    if (b) patchUpload(b.uid ?? '', null);
    pendingFocus.current = () => q(`#${CSS.escape(listId)}`);
    blocks.remove(i);
  };

  const chooseFile = async (uid: string, file: File | undefined) => {
    if (!file || !productId) return;
    const problem = checkImageFile(file);
    if (problem) return patchUpload(uid, { error: problem, progress: undefined });
    patchUpload(uid, { error: undefined, progress: 0 });
    try {
      const prepared = await prepareImage(file);
      const path = `${descriptionImagePrefix(productId)}${crypto.randomUUID()}.${prepared.ext}`;
      patchUpload(uid, { preview: URL.createObjectURL(prepared.blob) });
      await uploadWithProgress(path, prepared.blob, (progress) => patchUpload(uid, { progress }));
      session.uploaded(path);
      // The block may have moved (or been removed) while uploading: find it by uid.
      const index = getValues('description_blocks').findIndex((b) => b.uid === uid);
      if (index < 0) return void session.discard(path);
      const previous = getValues(`description_blocks.${index}`);
      if (previous.type === 'image' && previous.path) await session.discard(previous.path);
      const opts = { shouldDirty: true, shouldValidate: formState.isSubmitted };
      setValue(`description_blocks.${index}.path`, path, opts);
      setValue(`description_blocks.${index}.width`, prepared.width, opts);
      setValue(`description_blocks.${index}.height`, prepared.height, opts);
      patchUpload(uid, { progress: undefined });
    } catch (e) {
      patchUpload(uid, { progress: undefined, error: errorMessage(e) });
    }
  };

  return (
    <section className="ad-desc" aria-labelledby={`${listId}-title`}>
      <div className="ad-row ad-between">
        <h3 id={`${listId}-title`} className="ad-desc-title">
          About this product
        </h3>
        <Button
          type="button"
          variant="ghost"
          aria-expanded={showPreview}
          aria-controls={`${listId}-preview`}
          onClick={() => setShowPreview((v) => !v)}
        >
          {showPreview ? 'Hide preview' : 'Preview'}
        </Button>
      </div>
      <p className="ad-muted ad-small">
        Build the description from text and image blocks; the product page shows them in this order.
        Text supports **bold**, *italic*, lists and [links](https://…). Up to {MAX_BLOCKS} blocks
        and {MAX_IMAGE_BLOCKS} images.
      </p>

      <ol className="ad-blocks" id={listId} tabIndex={-1} aria-label="Description blocks">
        {blocks.fields.map((field, i) => {
          // Identity comes from the field array (always in step); content from live values,
          // which can lag one render behind an append/move.
          const b: EditorBlock = values[i]?.uid === field.uid ? (values[i] ?? field) : field;
          const uid = field.uid ?? field.id;
          const n = i + 1;
          const k = kind(b);
          const e = Array.isArray(blockErrors) ? blockErrors[i] : undefined;
          const up = uploads[uid];
          return (
            <li key={field.id} className="ad-block" data-block-uid={uid} data-block-type={k}>
              <fieldset>
                <legend>
                  Block {n} · {k === 'text' ? 'Text' : 'Image'}
                </legend>
                {b.type === 'text' ? (
                  <div className="ad-block-text">
                    <TextArea
                      label={`Text (block ${n})`}
                      rows={5}
                      maxLength={MAX_TEXT_CHARS}
                      hint={`${(b.markdown ?? '').length}/${MAX_TEXT_CHARS}`}
                      {...register(`description_blocks.${i}.markdown`)}
                      error={e && 'markdown' in e ? e.markdown?.message : undefined}
                    />
                    <div className="ad-block-preview" aria-label={`Live preview of block ${n}`}>
                      <div
                        className="pd-text"
                        // Sanitised by renderDescriptionMarkdown (raw HTML dropped, safe links).
                        dangerouslySetInnerHTML={{
                          __html: renderDescriptionMarkdown(b.markdown ?? ''),
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="ad-block-image">
                    <div className="ad-block-thumb">
                      {up?.preview || b.path ? (
                        <img
                          src={up?.preview ?? imageUrl(b.path ?? '')}
                          alt=""
                          width={b.width}
                          height={b.height}
                        />
                      ) : (
                        <span className="ad-muted ad-small">No image yet</span>
                      )}
                    </div>
                    <div className="ad-stack">
                      <div className="ad-field">
                        <label htmlFor={`${uid}-file`}>
                          {b.path ? `Replace image (block ${n})` : `Image file (block ${n})`}
                        </label>
                        <input
                          id={`${uid}-file`}
                          type="file"
                          accept={ACCEPTED_IMAGE_TYPES.join(',')}
                          disabled={up?.progress !== undefined}
                          aria-describedby={`${uid}-file-hint`}
                          onChange={(ev) => {
                            void chooseFile(uid, ev.target.files?.[0]);
                            ev.target.value = '';
                          }}
                        />
                        <p id={`${uid}-file-hint`} className="ad-hint">
                          JPEG, PNG, WebP or AVIF, up to 5 MB. Resized to 1600 px and saved as WebP.
                        </p>
                        {up?.progress !== undefined && (
                          <div className="ad-progress">
                            <progress
                              max={1}
                              value={up.progress}
                              aria-label={`Uploading image for block ${n}`}
                            />
                            <span role="status">{Math.round(up.progress * 100)}% uploaded</span>
                          </div>
                        )}
                        {up?.error && (
                          <p className="ad-error" role="alert">
                            {up.error}
                          </p>
                        )}
                        {!up?.error && e && 'path' in e && e.path?.message && (
                          <p className="ad-error" role="alert">
                            {e.path.message}
                          </p>
                        )}
                      </div>
                      <TextInput
                        label={`Alt text (block ${n})`}
                        hint="What the image shows, for people who can’t see it (5–200 characters)."
                        aria-required="true"
                        {...register(`description_blocks.${i}.alt`)}
                        error={e && 'alt' in e ? e.alt?.message : undefined}
                      />
                      <TextInput
                        label={`Caption (block ${n}, optional)`}
                        maxLength={200}
                        {...register(`description_blocks.${i}.caption`)}
                        error={e && 'caption' in e ? e.caption?.message : undefined}
                      />
                      <fieldset className="ad-radio-row ad-layout-choice">
                        <legend>Layout (block {n})</legend>
                        <label>
                          <input
                            type="radio"
                            value="full"
                            {...register(`description_blocks.${i}.layout`)}
                          />{' '}
                          Full width
                        </label>
                        <label>
                          <input
                            type="radio"
                            value="inset"
                            {...register(`description_blocks.${i}.layout`)}
                          />{' '}
                          Inset (beside the text on larger screens)
                        </label>
                      </fieldset>
                    </div>
                  </div>
                )}
                <div className="ad-row">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={i === 0}
                    data-move={`${uid}:-1`}
                    aria-label={`Move ${k} block ${n} up`}
                    onClick={() => move(i, -1)}
                  >
                    ↑ Up
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={i === blocks.fields.length - 1}
                    data-move={`${uid}:1`}
                    aria-label={`Move ${k} block ${n} down`}
                    onClick={() => move(i, 1)}
                  >
                    ↓ Down
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Remove ${k} block ${n}`}
                    onClick={() => void remove(i)}
                  >
                    Remove
                  </Button>
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>
      {blocks.fields.length === 0 && (
        <p className="ad-muted">No description yet. Add a text block to start.</p>
      )}
      {listError && (
        <p className="ad-error" role="alert">
          {listError}
        </p>
      )}

      <div className="ad-row">
        <Button
          type="button"
          onClick={() => add(textBlock())}
          disabled={blocks.fields.length >= MAX_BLOCKS}
        >
          + Add text
        </Button>
        <Button
          type="button"
          onClick={() => add(imageBlock())}
          disabled={
            !productId || blocks.fields.length >= MAX_BLOCKS || imageCount >= MAX_IMAGE_BLOCKS
          }
          aria-describedby={!productId ? `${listId}-img-hint` : undefined}
        >
          + Add image
        </Button>
        {!productId && (
          <span id={`${listId}-img-hint`} className="ad-hint">
            Save the product once to add images.
          </span>
        )}
      </div>

      {showPreview && (
        <div id={`${listId}-preview`} className="ad-desc-preview" aria-label="Product page preview">
          <p className="ad-tile-label">Preview — as on the product page</p>
          <h2 className="ad-desc-preview-title">About this product</h2>
          <div className="pd-body">
            {values.map((b, i) =>
              b.type === 'text' ? (
                <div
                  key={b.uid ?? i}
                  className="pd-text"
                  dangerouslySetInnerHTML={{ __html: renderDescriptionMarkdown(b.markdown ?? '') }}
                />
              ) : b.path || uploads[b.uid ?? '']?.preview ? (
                <figure key={b.uid ?? i} className={`pd-figure pd-figure--${b.layout ?? 'full'}`}>
                  <img
                    src={uploads[b.uid ?? '']?.preview ?? imageUrl(b.path ?? '')}
                    alt={b.alt ?? ''}
                    width={b.width}
                    height={b.height}
                  />
                  {b.caption?.trim() && <figcaption>{b.caption}</figcaption>}
                </figure>
              ) : null,
            )}
          </div>
        </div>
      )}

      {productId && <UnusedImages productId={productId} session={session} />}
    </section>
  );
}

/**
 * Clean-up task: files in this product's description folder that no saved or in-progress
 * block uses (e.g. an edit closed before saving, or a crash mid-upload).
 */
function UnusedImages({ productId, session }: { productId: string; session: UploadSession }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const prefix = descriptionImagePrefix(productId);
  const key = useMemo(() => ['description-files', productId], [productId]);
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await sb()
        .storage.from(BUCKET)
        .list(prefix.replace(/\/$/, ''), { limit: 200 });
      if (error) throw error;
      return data.filter((f) => f.id).map((f) => `${prefix}${f.name}`);
    },
  });
  const inUse = session.inUse();
  const unused = (q.data ?? []).filter((p) => !inUse.has(p));
  if (!unused.length) return null;
  return (
    <div className="ad-unused" role="status">
      <p>
        {unused.length} uploaded description image{unused.length === 1 ? ' isn’t' : 's aren’t'} used
        by this product (for example from an edit that was closed before saving).
      </p>
      <Button
        type="button"
        variant="ghost"
        busy={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await removeFiles(unused);
            toast('success', 'Unused images deleted.');
          } catch (e) {
            toast('error', errorMessage(e));
          } finally {
            setBusy(false);
            void qc.invalidateQueries({ queryKey: key });
          }
        }}
      >
        Delete unused images
      </Button>
    </div>
  );
}
