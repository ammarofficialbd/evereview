'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Code2,
  FileUp,
  LogIn,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { ItemCard } from './ItemCard';
import {
  bulkCreateCommunityItems,
  countWords,
  createCommunityItem,
  MAX_JSON_ITEMS_PER_IMPORT,
  normalizeLookupName,
  parseBulkItemsJson,
  type BulkImportSummary,
} from '@/lib/reviews-service';
import {
  DEFAULT_COUNTRIES,
  getPersonSubCategoryGroups,
  VALIDATION_LIMITS,
  type ItemCategory,
  type ReviewItem,
} from '@/lib/types';

const SUBCATEGORY_PLACEHOLDERS: Record<string, string> = {
  'Mobile & Tab': 'e.g. iPhone 16 Pro, Samsung Galaxy Tab S10, Pixel 9...',
  Laptop: 'e.g. MacBook Pro M4, Dell XPS 14, ThinkPad X1 Carbon...',
  'Computer Equipment': 'e.g. Logitech MX Master 3S, LG 27" 4K Monitor, Keychron Q1...',
  'Audio & Wearables': 'e.g. Sony WH-1000XM5, Apple Watch Ultra 2, AirPods Pro...',
  'Camera & Photo': 'e.g. Sony A7 IV, Fujifilm X100VI, DJI Osmo Pocket 3...',
  'Home Products': 'e.g. Dyson V15 Detect, Philips Hue Starter Kit, Ergonomic Chair...',
  'Kitchen Products': 'e.g. Ninja DualZone Air Fryer, Breville Barista Express, Lodge Skillet...',
  'Home Appliances': 'e.g. LG Front Load Washer, Coway Air Purifier, Midea Inverter AC...',
  'Gaming & Console': 'e.g. PlayStation 5 Pro, Steam Deck OLED, DualSense Edge...',
  Doctor: 'e.g. Dr. Devi Shetty, Dr. Andrew Huberman...',
  Cardiologist: 'e.g. Dr. Valentin Fuster, Dr. Eric Topol...',
  'University Professor': 'e.g. Prof. Walter Lewin, Prof. Andrew Ng...',
  YouTuber: 'e.g. Marques Brownlee (MKBHD), MrBeast, Veritasium...',
  'Software Engineer': 'e.g. Linus Torvalds, Guillermo Rauch, Dan Abramov...',
  Entrepreneur: 'e.g. Jensen Huang, Melanie Perkins, Brian Chesky...',
  Cricketer: 'e.g. Shakib Al Hasan, Virat Kohli, Pat Cummins...',
  Lawyer: 'e.g. Amal Clooney, Alan Dershowitz...',
};

const SAMPLE_JSON_TEMPLATE = JSON.stringify(
  [
    {
      name: 'Samsung Galaxy S25 Ultra',
      brand: 'Samsung',
      category: 'Product',
      subCategory: 'Mobile & Tab',
      description:
        'Flagship Android smartphone featuring a 6.9-inch AMOLED display, titanium frame, S Pen support, and pro-grade multi-lens camera system.',
      imageUrl: '',
    },
    {
      name: 'MacBook Air 13 M3',
      brand: 'Apple',
      category: 'Product',
      subCategory: 'Laptop',
      description:
        'Ultra-thin fanless laptop powered by Apple M3 silicon with all-day battery life, Liquid Retina display, and MagSafe charging.',
      imageUrl: '',
    },
    {
      name: 'Logitech MX Master 3S',
      brand: 'Logitech',
      category: 'Product',
      subCategory: 'Computer Equipment',
      description:
        'Ergonomic wireless productivity mouse with quiet clicks, 8K DPI sensor, MagSpeed electromagnetic scroll wheel, and multi-device pairing.',
      imageUrl: '',
    },
    {
      name: 'Ninja DualZone Air Fryer',
      brand: 'Ninja',
      category: 'Product',
      subCategory: 'Kitchen Products',
      description:
        'Dual-basket countertop air fryer with Smart Finish and Match Cook modes for preparing two dishes simultaneously.',
      imageUrl: '',
    },
  ],
  null,
  2
);

export type AddItemMode = 'single' | 'json';

export function AddItemPanel({
  initialName = '',
  initialCategory = 'Product',
  initialSubCategory = '',
  initialBrand = '',
  initialCountry = '',
  initialMode = 'single',
  excludeCategories = [],
  lockCategory = false,
  existingExactMatch,
  onClose,
  title = 'Add a New Item on the Spot',
}: {
  initialName?: string;
  initialCategory?: ItemCategory;
  initialSubCategory?: string;
  initialBrand?: string;
  initialCountry?: string;
  initialMode?: AddItemMode;
  excludeCategories?: string[];
  lockCategory?: boolean;
  existingExactMatch?: ReviewItem | null;
  onClose?: () => void;
  title?: string;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    user,
    isAdmin,
    signInWithGoogle,
    authBusy,
    items,
    categories,
    subCategoriesMap,
    brands,
  } = useFirebase();

  const selectableCategories = useMemo(() => {
    if (lockCategory) return [initialCategory];
    if (!excludeCategories || excludeCategories.length === 0) return categories;
    const excluded = new Set(excludeCategories.map((c) => c.toLowerCase()));
    const filtered = categories.filter((c) => !excluded.has(c.toLowerCase()));
    return filtered.length > 0 ? filtered : categories;
  }, [categories, excludeCategories, lockCategory, initialCategory]);

  const [mode, setMode] = useState<AddItemMode>(initialMode);
  const [prevInitialMode, setPrevInitialMode] = useState<AddItemMode>(initialMode);
  if (initialMode !== prevInitialMode) {
    setPrevInitialMode(initialMode);
    setMode(initialMode);
  }

  const effectiveMode: AddItemMode = isAdmin ? mode : 'single';

  const [name, setName] = useState(initialName);
  const [prevInitialName, setPrevInitialName] = useState(initialName);
  if (initialName !== prevInitialName) {
    setPrevInitialName(initialName);
    setName(initialName);
  }

  const [category, setCategory] = useState<ItemCategory>(initialCategory);
  const [prevInitialCategory, setPrevInitialCategory] = useState<ItemCategory>(initialCategory);
  if (initialCategory !== prevInitialCategory) {
    setPrevInitialCategory(initialCategory);
    setCategory(initialCategory);
  }
  const [subCategory, setSubCategory] = useState<string>(initialSubCategory);
  const [brand, setBrand] = useState<string>(initialBrand);
  const [prevInitialBrand, setPrevInitialBrand] = useState<string>(initialBrand);
  if (initialBrand !== prevInitialBrand) {
    setPrevInitialBrand(initialBrand);
    setBrand(initialBrand);
  }
  const [country, setCountry] = useState<string>(initialCountry);
  const [prevInitialCountry, setPrevInitialCountry] = useState<string>(initialCountry);
  if (initialCountry !== prevInitialCountry) {
    setPrevInitialCountry(initialCountry);
    setCountry(initialCountry);
  }
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [serverExistingItem, setServerExistingItem] = useState<ReviewItem | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Bulk JSON state
  const [jsonInput, setJsonInput] = useState('');
  const [jsonImporting, setJsonImporting] = useState(false);
  const [jsonErrorMsg, setJsonErrorMsg] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<BulkImportSummary | null>(null);

  const effectiveCategory: ItemCategory = lockCategory
    ? initialCategory
    : selectableCategories.includes(category)
    ? category
    : selectableCategories[0] || 'Product';
  const availableSubCategories = useMemo(
    () => subCategoriesMap[effectiveCategory] || [],
    [subCategoriesMap, effectiveCategory]
  );
  const personSubGroups = useMemo(
    () =>
      effectiveCategory === 'Person'
        ? getPersonSubCategoryGroups(availableSubCategories)
        : [],
    [effectiveCategory, availableSubCategories]
  );
  const [activePersonQuickGroup, setActivePersonQuickGroup] = useState<string>(
    'Healthcare & Medical'
  );
  const resolvedPersonQuickGroup = useMemo(() => {
    if (personSubGroups.length === 0) return null;
    return (
      personSubGroups.find((g) => g.label === activePersonQuickGroup) ||
      personSubGroups[0]
    );
  }, [personSubGroups, activePersonQuickGroup]);
  const effectiveSubCategory = availableSubCategories.includes(subCategory)
    ? subCategory
    : '';
  const effectiveBrand = brands.includes(brand) ? brand : '';
  const effectiveCountry =
    effectiveCategory === 'Person'
      ? DEFAULT_COUNTRIES.find((c) => c.toLowerCase() === country.trim().toLowerCase()) || ''
      : '';
  const namePlaceholder =
    SUBCATEGORY_PLACEHOLDERS[effectiveSubCategory] ||
    (effectiveCategory === 'Person'
      ? 'e.g. Dr. Andrew Huberman, Prof. Andrew Ng, MKBHD, Shakib Al Hasan...'
      : 'e.g. iPhone 16 Pro, MacBook Air, Ninja Air Fryer, Kyoto, Inception...');

  const normalizedInput = normalizeLookupName(name);
  const descriptionWordCount = useMemo(() => countWords(description), [description]);
  const isOverWordLimit =
    descriptionWordCount > VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS;

  const matchedExistingItem = useMemo(() => {
    if (!normalizedInput) return null;
    if (
      serverExistingItem &&
      normalizeLookupName(serverExistingItem.name) === normalizedInput
    ) {
      return serverExistingItem;
    }
    if (
      existingExactMatch &&
      normalizeLookupName(existingExactMatch.name) === normalizedInput
    ) {
      return existingExactMatch;
    }
    return (
      items.find(
        (it) =>
          it.nameLower === normalizedInput ||
          normalizeLookupName(it.name) === normalizedInput
      ) ?? null
    );
  }, [normalizedInput, serverExistingItem, existingExactMatch, items]);

  const existingNamesSet = useMemo(() => {
    const set = new Set<string>();
    for (const it of items) {
      set.add(it.nameLower || normalizeLookupName(it.name));
    }
    return set;
  }, [items]);

  const jsonPreview = useMemo(() => {
    const parsed = parseBulkItemsJson(jsonInput, {
      category: effectiveCategory,
      subCategory: effectiveSubCategory,
      brand: effectiveBrand,
      country: effectiveCountry,
      allowedCategories: selectableCategories,
      subCategoriesMap,
      allowedBrands: brands,
    });

    const seenInPayload = new Set<string>();
    const annotatedRows = parsed.rows.map((row) => {
      if (row.error) {
        return { ...row, previewStatus: 'invalid' as const, previewNote: row.error };
      }
      if (existingNamesSet.has(row.nameLower)) {
        return {
          ...row,
          previewStatus: 'duplicate' as const,
          previewNote: 'Already exists in directory (will skip)',
        };
      }
      if (seenInPayload.has(row.nameLower)) {
        return {
          ...row,
          previewStatus: 'duplicate' as const,
          previewNote: 'Duplicate inside JSON (will skip)',
        };
      }
      seenInPayload.add(row.nameLower);
      return {
        ...row,
        previewStatus: 'ready' as const,
        previewNote: 'Ready to import',
      };
    });

    return {
      parseError: parsed.parseError,
      rows: annotatedRows,
      readyCount: annotatedRows.filter((r) => r.previewStatus === 'ready').length,
      duplicateCount: annotatedRows.filter((r) => r.previewStatus === 'duplicate').length,
      invalidCount: annotatedRows.filter((r) => r.previewStatus === 'invalid').length,
    };
  }, [
    jsonInput,
    effectiveCategory,
    effectiveSubCategory,
    effectiveBrand,
    effectiveCountry,
    selectableCategories,
    subCategoriesMap,
    brands,
    existingNamesSet,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Please enter an item name.');
      return;
    }

    if (isOverWordLimit) {
      setErrorMsg(
        `Description must be ${VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS} words or fewer (currently ${descriptionWordCount} words).`
      );
      return;
    }

    if (effectiveCategory === 'Person' && !effectiveCountry) {
      setErrorMsg('Please select a country for this person.');
      return;
    }

    if (matchedExistingItem) {
      setServerExistingItem(matchedExistingItem);
      return;
    }

    let activeUser = user;
    if (!activeUser) {
      activeUser = await signInWithGoogle();
      if (!activeUser) return;
    }

    setSubmitting(true);
    try {
      const result = await createCommunityItem({
        user: activeUser,
        name: trimmed,
        category: effectiveCategory,
        subCategory: effectiveSubCategory,
        brand: effectiveCategory === 'Person' ? '' : effectiveBrand,
        country: effectiveCategory === 'Person' ? effectiveCountry : '',
        description,
        imageUrl,
        isSponsored: false,
        allowedCategories: selectableCategories,
        subCategoriesMap,
        allowedBrands: brands,
      });

      if (result.status === 'existing') {
        setServerExistingItem(result.item);
        setSubmitting(false);
        return;
      }

      router.push(`/items/${result.itemId}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add item. Please try again.');
      setSubmitting(false);
    }
  };

  const handleJsonFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setJsonErrorMsg(null);
    setImportSummary(null);

    if (file.size > 2 * 1024 * 1024) {
      setJsonErrorMsg('JSON file must be 2 MB or smaller.');
      e.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      setJsonInput(text);
    } catch {
      setJsonErrorMsg('Could not read the selected JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleJsonImport = async () => {
    setJsonErrorMsg(null);
    setImportSummary(null);

    if (!jsonInput.trim()) {
      setJsonErrorMsg('Paste JSON data or upload a .json file first.');
      return;
    }
    if (jsonPreview.parseError) {
      setJsonErrorMsg(jsonPreview.parseError);
      return;
    }
    if (jsonPreview.readyCount === 0) {
      setJsonErrorMsg('No new valid items to import (all entries are either invalid or already exist).');
      return;
    }

    if (!user || !isAdmin) {
      setJsonErrorMsg('Only the site admin can import JSON items.');
      return;
    }

    setJsonImporting(true);
    try {
      const parsed = parseBulkItemsJson(jsonInput, {
        category: effectiveCategory,
        subCategory: effectiveSubCategory,
        brand: effectiveBrand,
        allowedCategories: selectableCategories,
        subCategoriesMap,
        allowedBrands: brands,
      });
      const summary = await bulkCreateCommunityItems({
        user,
        rows: parsed.rows,
        allowedCategories: selectableCategories,
        subCategoriesMap,
      });
      setImportSummary(summary);
      if (summary.createdCount > 0) {
        setJsonInput('');
      }
    } catch (err) {
      setJsonErrorMsg(
        err instanceof Error ? err.message : 'Unable to import JSON items. Please try again.'
      );
    } finally {
      setJsonImporting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border-2 border-[#08141E] p-5 sm:p-7 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
            Add to Shared Community Index
          </div>
          <h3 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase text-[#08141E]">
            {effectiveMode === 'json' ? 'Import Items from JSON Data' : title}
          </h3>
        </div>

        <div className="flex items-center gap-2 self-start">
          {isAdmin && (
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F4F3EC] border border-[#E2E0D4]">
              <button
                type="button"
                onClick={() => {
                  setMode('single');
                  setJsonErrorMsg(null);
                }}
                className={`min-h-[34px] px-3 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wider transition-colors ${
                  effectiveMode === 'single'
                    ? 'bg-[#08141E] text-[#EDE722]'
                    : 'text-[#4B525C] hover:text-[#08141E]'
                }`}
              >
                Single Item
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('json');
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wider transition-colors ${
                  effectiveMode === 'json'
                    ? 'bg-[#08141E] text-[#EDE722]'
                    : 'text-[#4B525C] hover:text-[#08141E]'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>JSON Import</span>
              </button>
            </div>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close add item form"
              className="min-w-[40px] min-h-[40px] rounded-lg border border-[#E2E0D4] flex items-center justify-center text-[#5A606B] hover:text-[#08141E] hover:border-[#08141E] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {effectiveMode === 'json' ? (
        <div className="space-y-4">
          <div className="bg-[#FAF9F5] rounded-xl border border-[#E2E0D4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#08141E]">
                Paste a JSON Array or Upload a .json File (up to {MAX_JSON_ITEMS_PER_IMPORT} items)
              </div>
              <p className="text-xs text-[#4B525C]">
                Supports{' '}
                <code className="px-1.5 py-0.5 rounded bg-white border border-[#E2E0D4] font-mono text-[11px]">
                  name
                </code>{' '}
                (required),{' '}
                <code className="px-1.5 py-0.5 rounded bg-white border border-[#E2E0D4] font-mono text-[11px]">
                  brand
                </code>
                ,{' '}
                <code className="px-1.5 py-0.5 rounded bg-white border border-[#E2E0D4] font-mono text-[11px]">
                  category
                </code>
                ,{' '}
                <code className="px-1.5 py-0.5 rounded bg-white border border-[#E2E0D4] font-mono text-[11px]">
                  subCategory
                </code>
                ,{' '}
                <code className="px-1.5 py-0.5 rounded bg-white border border-[#E2E0D4] font-mono text-[11px]">
                  country
                </code>{' '}
                (required for Person),{' '}
                <code className="px-1.5 py-0.5 rounded bg-white border border-[#E2E0D4] font-mono text-[11px]">
                  description
                </code>
                , and{' '}
                <code className="px-1.5 py-0.5 rounded bg-white border border-[#E2E0D4] font-mono text-[11px]">
                  imageUrl
                </code>
                . Duplicates are skipped automatically.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setJsonInput(SAMPLE_JSON_TEMPLATE);
                  setJsonErrorMsg(null);
                  setImportSummary(null);
                }}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#D6D3C4] text-[#08141E] text-xs font-bold hover:border-[#08141E] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0E948C]" aria-hidden="true" />
                <span>Load Sample JSON</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleJsonFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-bold hover:bg-[#13293D] transition-colors"
              >
                <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload .json File</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="json-default-category"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#5A606B]"
              >
                Fallback Category
              </label>
              <select
                id="json-default-category"
                value={effectiveCategory}
                disabled={lockCategory}
                onChange={(e) => {
                  const nextCat = e.target.value as ItemCategory;
                  setCategory(nextCat);
                  if (nextCat !== 'Person') {
                    setCountry('');
                  } else {
                    setBrand('');
                  }
                  if (!(subCategoriesMap[nextCat] || []).includes(subCategory)) {
                    setSubCategory('');
                  }
                }}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-semibold text-[#08141E] focus:outline-none focus:border-[#08141E] disabled:opacity-75"
              >
                {selectableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="json-default-subcategory"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#5A606B]"
              >
                Fallback Sub-Category
              </label>
              <select
                id="json-default-subcategory"
                value={effectiveSubCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-semibold text-[#08141E] focus:outline-none focus:border-[#08141E]"
              >
                <option value="">None / General</option>
                {effectiveCategory === 'Person' && personSubGroups.length > 0
                  ? personSubGroups.map((grp) => (
                      <optgroup key={grp.label} label={grp.label}>
                        {grp.items.map((sub) => (
                          <option key={`${grp.label}-${sub}`} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </optgroup>
                    ))
                  : availableSubCategories.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
              </select>
            </div>

            {effectiveCategory === 'Person' ? (
              <div className="space-y-1">
                <label
                  htmlFor="json-default-country"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#5A606B]"
                >
                  Fallback Country (Person)
                </label>
                <select
                  id="json-default-country"
                  value={effectiveCountry}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-semibold text-[#08141E] focus:outline-none focus:border-[#08141E]"
                >
                  <option value="">Require in JSON</option>
                  {DEFAULT_COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label
                  htmlFor="json-default-brand"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#5A606B]"
                >
                  Fallback Brand
                </label>
                <select
                  id="json-default-brand"
                  value={effectiveBrand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-semibold text-[#08141E] focus:outline-none focus:border-[#08141E]"
                >
                  <option value="">None / Unbranded</option>
                  {brands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="json-items-textarea"
                className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
              >
                JSON Data
              </label>
              {jsonInput.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setJsonInput('');
                    setJsonErrorMsg(null);
                    setImportSummary(null);
                  }}
                  className="text-[11px] font-bold text-[#E63928] hover:underline"
                >
                  Clear JSON
                </button>
              )}
            </div>
            <textarea
              id="json-items-textarea"
              rows={8}
              value={jsonInput}
              onChange={(e) => {
                setJsonInput(e.target.value);
                setJsonErrorMsg(null);
                setImportSummary(null);
              }}
              spellCheck={false}
              placeholder={`[\n  {\n    "name": "iPhone 16 Pro",\n    "category": "Product",\n    "subCategory": "Mobile & Tab",\n    "description": "Titanium flagship phone with A18 Pro chip and 5x telephoto camera.",\n    "imageUrl": "https://example.com/iphone.jpg"\n  }\n]`}
              className="w-full px-4 py-3 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] font-mono text-xs leading-relaxed text-[#08141E] placeholder:text-[#8A8778] focus:outline-none focus:border-[#08141E] focus:bg-white transition-colors resize-y"
            />
          </div>

          {jsonPreview.parseError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#E63928]/10 border border-[#E63928]/30 text-xs font-semibold text-[#E63928]"
            >
              {jsonPreview.parseError}
            </div>
          )}

          {!jsonPreview.parseError && jsonPreview.rows.length > 0 && (
            <div className="rounded-xl border border-[#E2E0D4] overflow-hidden">
              <div className="bg-[#F4F3EC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E0D4]">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#08141E]">
                  Live JSON Preview ({jsonPreview.rows.length}{' '}
                  {jsonPreview.rows.length === 1 ? 'item' : 'items'})
                </span>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded bg-[#148F55]/15 text-[#148F55]">
                    {jsonPreview.readyCount} Ready
                  </span>
                  {jsonPreview.duplicateCount > 0 && (
                    <span className="px-2 py-0.5 rounded bg-[#D97706]/15 text-[#92400E]">
                      {jsonPreview.duplicateCount} Duplicate (Skip)
                    </span>
                  )}
                  {jsonPreview.invalidCount > 0 && (
                    <span className="px-2 py-0.5 rounded bg-[#E63928]/15 text-[#E63928]">
                      {jsonPreview.invalidCount} Invalid
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto divide-y divide-[#F0EFE7]">
                {jsonPreview.rows.map((row) => (
                  <div
                    key={row.index}
                    className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-[#5A606B]">
                          #{row.index}
                        </span>
                        <span className="font-extrabold text-[#08141E] truncate">
                          {row.name || '(Missing name)'}
                        </span>
                        {row.brand && (
                          <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-white text-[10px] font-extrabold uppercase">
                            {row.brand}
                          </span>
                        )}
                        {row.category === 'Person' && row.country && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0E948C]/15 text-[#08141E] text-[10px] font-extrabold uppercase">
                            {row.country}
                          </span>
                        )}
                        <span className="text-[11px] font-bold text-[#0E948C]">
                          {row.category}
                          {row.subCategory ? ` › ${row.subCategory}` : ''}
                        </span>
                      </div>
                      {row.description && (
                        <p className="text-[11px] text-[#5A606B] line-clamp-1">
                          {row.description}
                        </p>
                      )}
                    </div>

                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        row.previewStatus === 'ready'
                          ? 'text-[#148F55]'
                          : row.previewStatus === 'duplicate'
                          ? 'text-[#D97706]'
                          : 'text-[#E63928]'
                      }`}
                    >
                      {row.previewNote}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {jsonErrorMsg && (
            <div role="alert" className="text-xs font-semibold text-[#E63928]">
              {jsonErrorMsg}
            </div>
          )}

          {importSummary && (
            <div className="rounded-xl border-2 border-[#148F55] bg-[#148F55]/5 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="w-5 h-5 text-[#148F55] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#148F55]">
                    JSON Import Complete
                  </div>
                  <p className="text-xs font-medium text-[#08141E]">
                    Added <strong>{importSummary.createdCount}</strong> new{' '}
                    {importSummary.createdCount === 1 ? 'item' : 'items'}
                    {importSummary.duplicateCount > 0
                      ? ` · Skipped ${importSummary.duplicateCount} duplicates`
                      : ''}
                    {importSummary.invalidCount > 0
                      ? ` · Ignored ${importSummary.invalidCount} invalid`
                      : ''}
                    .
                  </p>
                </div>
              </div>

              {importSummary.results.some((r) => r.status === 'created') && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {importSummary.results
                    .filter((r) => r.status === 'created' && r.itemId)
                    .slice(0, 12)
                    .map((r) => (
                      <Link
                        key={r.itemId}
                        href={`/items/${r.itemId}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#148F55]/40 text-[11px] font-bold text-[#08141E] hover:border-[#08141E]"
                      >
                        <span>{r.name}</span>
                        <ArrowRight className="w-3 h-3 text-[#148F55]" aria-hidden="true" />
                      </Link>
                    ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#5A606B]">
              {user
                ? 'Valid JSON items are published directly to the shared directory with duplicate protection.'
                : 'Sign in with Google to import JSON items into the community index.'}
            </p>
            <button
              type="button"
              disabled={
                jsonImporting ||
                authBusy ||
                Boolean(jsonPreview.parseError) ||
                jsonPreview.readyCount === 0
              }
              onClick={() => void handleJsonImport()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {user ? (
                <>
                  <Plus className="w-4 h-4" />
                  <span>
                    {jsonImporting
                      ? 'Importing JSON Items...'
                      : `Import ${jsonPreview.readyCount || 0} ${
                          jsonPreview.readyCount === 1 ? 'Item' : 'Items'
                        }`}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{authBusy ? 'Signing in...' : 'Sign in & Import JSON'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : matchedExistingItem ? (
        <div className="bg-[#F4F3EC] rounded-xl border border-[#08141E] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-[#0E948C] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-extrabold uppercase tracking-wide text-[#08141E]">
                  Already Added — Showing Existing Item
                </p>
                <p className="text-xs text-[#4B525C]">
                  &ldquo;{matchedExistingItem.name}&rdquo; is already published in Evereview. Open the existing page to rate 1–7 stars or review it.
                </p>
              </div>
            </div>
            <Link
              href={`/items/${matchedExistingItem.id}`}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open Existing Item</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="max-w-md">
            <ItemCard item={matchedExistingItem} />
          </div>

          <div>
            <button
              type="button"
              onClick={() => {
                setName('');
                setServerExistingItem(null);
              }}
              className="text-xs font-bold text-[#0E948C] hover:underline"
            >
              Search or type a different item name
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-4 space-y-1.5">
              <label
                htmlFor="add-item-name"
                className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
              >
                {effectiveCategory === 'Person' ? 'Person Name' : 'Item Name'}
              </label>
              <input
                id="add-item-name"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.ITEM_NAME_MAX}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setServerExistingItem(null);
                }}
                placeholder={namePlaceholder}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#08141E] placeholder:text-[#8A8778] focus:outline-none focus:border-[#08141E] focus:bg-white transition-colors"
              />
            </div>

            {effectiveCategory === 'Person' ? (
              <div className="sm:col-span-3 space-y-1.5">
                <label
                  htmlFor="add-item-country"
                  className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                >
                  Country *
                </label>
                <select
                  id="add-item-country"
                  required
                  value={effectiveCountry}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#08141E] focus:outline-none focus:border-[#08141E] focus:bg-white transition-colors"
                >
                  <option value="">Select Country...</option>
                  {DEFAULT_COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="sm:col-span-3 space-y-1.5">
                <label
                  htmlFor="add-item-brand"
                  className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                >
                  Brand (Optional)
                </label>
                <select
                  id="add-item-brand"
                  value={effectiveBrand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#08141E] focus:outline-none focus:border-[#08141E] focus:bg-white transition-colors"
                >
                  <option value="">No Brand / General</option>
                  {brands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="add-item-category"
                className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
              >
                Category
              </label>
              <select
                id="add-item-category"
                value={effectiveCategory}
                disabled={lockCategory}
                onChange={(e) => {
                  const nextCat = e.target.value as ItemCategory;
                  setCategory(nextCat);
                  if (nextCat !== 'Person') {
                    setCountry('');
                  } else {
                    setBrand('');
                  }
                  if (!(subCategoriesMap[nextCat] || []).includes(subCategory)) {
                    setSubCategory('');
                  }
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#08141E] focus:outline-none focus:border-[#08141E] focus:bg-white transition-colors disabled:opacity-75"
              >
                {selectableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3 space-y-1.5">
              <label
                htmlFor="add-item-subcategory"
                className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
              >
                {effectiveCategory === 'Person' ? 'Profession / Role' : 'Sub-Category'}
              </label>
              <select
                id="add-item-subcategory"
                value={effectiveSubCategory}
                onChange={(e) => {
                  const nextSub = e.target.value;
                  setSubCategory(nextSub);
                  if (effectiveCategory === 'Person' && nextSub) {
                    const matched = personSubGroups.find((g) => g.items.includes(nextSub));
                    if (matched) setActivePersonQuickGroup(matched.label);
                  }
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#08141E] focus:outline-none focus:border-[#08141E] focus:bg-white transition-colors"
              >
                <option value="">General / All {effectiveCategory}</option>
                {effectiveCategory === 'Person' && personSubGroups.length > 0
                  ? personSubGroups.map((grp) => (
                      <optgroup key={grp.label} label={grp.label}>
                        {grp.items.map((sub) => (
                          <option key={`${grp.label}-${sub}`} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </optgroup>
                    ))
                  : availableSubCategories.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
              </select>
            </div>
          </div>

          {availableSubCategories.length > 0 && (
            effectiveCategory === 'Person' && personSubGroups.length > 0 ? (
              <div className="space-y-2.5 pt-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A606B]">
                  Browse Person Profession Groups ({personSubGroups.length} Categories · {availableSubCategories.length} Roles)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {personSubGroups.map((grp, grpIdx) => {
                    const isGroupActive = resolvedPersonQuickGroup?.label === grp.label;
                    const containsSelected = Boolean(
                      effectiveSubCategory && grp.items.includes(effectiveSubCategory)
                    );
                    return (
                      <button
                        key={grp.label}
                        type="button"
                        onClick={() => setActivePersonQuickGroup(grp.label)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors border ${
                          isGroupActive
                            ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                            : containsSelected
                            ? 'bg-[#0E948C]/15 text-[#08141E] border-[#0E948C]'
                            : 'bg-[#FAF9F5] text-[#26323F] border-[#D6D3C4] hover:border-[#08141E]'
                        }`}
                      >
                        {grpIdx + 1}. {grp.label}
                      </button>
                    );
                  })}
                </div>
                {resolvedPersonQuickGroup && (
                  <div className="rounded-xl bg-[#FAF9F5] border border-[#E2E0D4] p-3 space-y-2">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                      {resolvedPersonQuickGroup.label} Subcategories
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {resolvedPersonQuickGroup.items.map((sub) => {
                        const active = effectiveSubCategory === sub;
                        return (
                          <button
                            key={`${resolvedPersonQuickGroup.label}-${sub}`}
                            type="button"
                            onClick={() => setSubCategory(active ? '' : sub)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors border ${
                              active
                                ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                                : 'bg-white text-[#26323F] border-[#D6D3C4] hover:border-[#08141E]'
                            }`}
                          >
                            {sub}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A606B]">
                  Quick Pick {effectiveCategory} Sub-Category
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableSubCategories.map((sub) => {
                    const active = effectiveSubCategory === sub;
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setSubCategory(active ? '' : sub)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors border ${
                          active
                            ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                            : 'bg-[#FAF9F5] text-[#26323F] border-[#D6D3C4] hover:border-[#08141E]'
                        }`}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>
              </div>
            )
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="add-item-image-url"
              className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
            >
              Item Image URL (Optional — shown on the left card panel)
            </label>
            <input
              id="add-item-image-url"
              type="url"
              maxLength={VALIDATION_LIMITS.MEDIA_URL_MAX}
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://example.com/product-or-place-photo.jpg"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#08141E] placeholder:text-[#8A8778] focus:outline-none focus:border-[#08141E] focus:bg-white transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="add-item-description"
                className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
              >
                Readable Description (Optional · up to {VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS} words)
              </label>
              <span
                className={`text-xs font-bold tabular-nums ${
                  isOverWordLimit ? 'text-[#E63928]' : 'text-[#5A606B]'
                }`}
              >
                {descriptionWordCount} / {VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS} words
              </span>
            </div>
            <textarea
              id="add-item-description"
              rows={5}
              maxLength={VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write a clear, readable overview for this product, mobile phone, movie/show, place, or person (key specs, highlights, or background — up to 500 words)..."
              className="w-full px-4 py-3 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-[15px] leading-relaxed text-[#08141E] placeholder:text-[#8A8778] focus:outline-none focus:border-[#08141E] focus:bg-white transition-colors resize-y"
            />
            <p className="text-[11px] text-[#5A606B]">
              Supports paragraphs and line breaks so readers can scan specifications, context, or background comfortably.
            </p>
          </div>

          {errorMsg && (
            <div role="alert" className="text-xs font-semibold text-[#E63928]">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#5A606B]">
              {user ? (
                <>
                  Creates a public page immediately so anyone can rate it 1–7 stars.{' '}
                  <Link href="/ads" className="font-bold text-[#0E948C] hover:underline">
                    Request free Sponsored Spotlight →
                  </Link>
                </>
              ) : (
                'Sign in with Google to add this item and leave the first review.'
              )}
            </p>
            <button
              type="submit"
              disabled={submitting || authBusy || isOverWordLimit}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {user ? (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{submitting ? 'Checking & Creating...' : 'Create & Open Page'}</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{authBusy ? 'Signing in...' : 'Sign in & Add Item'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
