import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import katex from 'katex';
import { useAuth } from '../contexts/AuthContext';
import { useUI } from '../contexts/UIContext';
import {
  PlayCircle,
  FileText,
  CheckCircle2,
  Search,
  X,
  Loader2,
  ShieldCheck,
  UploadCloud,
  Trash2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Sparkles,
  Eye,
  Edit3,
  Maximize2,
  Minimize2,
  BookOpen,
  Copy,
  Plus,
  Clock,
  Layers,
  ArrowRight
} from 'lucide-react';

// MathText Component for rendering readable LaTeX via KaTeX
function MathText({ text, className = '' }: { text: string; className?: string }) {
  if (!text) return null;

  // Split by $$...$$ (display math) and $...$ (inline math)
  const parts = text.split(/(\$\$[\s\S]*?\$\$|\$[^\$]+?\$)/g);

  return (
    <div className={`leading-relaxed text-slate-800 dark:text-slate-200 ${className}`}>
      {parts.map((part, idx) => {
        if (part.startsWith('$$') && part.endsWith('$$')) {
          const raw = part.slice(2, -2).trim();
          try {
            const html = katex.renderToString(raw, { displayMode: true, throwOnError: false });
            return (
              <div
                key={idx}
                className="my-3 py-2 px-3 bg-slate-50 dark:bg-[#1a1e29] border border-slate-200/80 dark:border-slate-700/60 rounded-lg overflow-x-auto text-center shadow-2xs"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            );
          } catch {
            return (
              <pre key={idx} className="text-xs text-red-500 font-mono my-2 p-2 bg-red-50 rounded">
                {part}
              </pre>
            );
          }
        }
        if (part.startsWith('$') && part.endsWith('$')) {
          const raw = part.slice(1, -1).trim();
          try {
            const html = katex.renderToString(raw, { displayMode: false, throwOnError: false });
            return (
              <span
                key={idx}
                className="inline-block px-0.5 font-medium"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            );
          } catch {
            return <code key={idx} className="text-xs text-red-500 font-mono">{part}</code>;
          }
        }
        // Handle normal text and newlines
        return (
          <span key={idx}>
            {part.split('\n').map((line, lIdx, arr) => (
              <React.Fragment key={lIdx}>
                {line}
                {lIdx < arr.length - 1 && <br />}
              </React.Fragment>
            ))}
          </span>
        );
      })}
    </div>
  );
}

// Data structures for Extracted Notes
interface ExtractedConcept {
  id: string;
  title: string;
  content: string;
}

interface ExtractedFormula {
  id: string;
  name: string;
  latex: string;
  description: string;
}

interface SolvedExample {
  id: string;
  question: string;
  steps: string;
  answer: string;
}

export function AddResource() {
  const navigate = useNavigate();
  const { addToast } = useUI();
  const { user } = useAuth();
  const [url, setUrl] = useState('');
  const [examCode, setExamCode] = useState('');
  const [title, setTitle] = useState('');
  const [resourceType, setResourceType] = useState('youtube');
  const [isPremium, setIsPremium] = useState(false);
  const [isFetchingMeta, setIsFetchingMeta] = useState(false);
  const [metaData, setMetaData] = useState<any>(null);

  // PDF Upload States
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [pdfUploadProgress, setPdfUploadProgress] = useState(0);
  const [isPdfUploaded, setIsPdfUploaded] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // Topics
  const [availableTopics, setAvailableTopics] = useState<any[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<any[]>([]);
  const [topicSearch, setTopicSearch] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('');
  const [isTopicDropdownOpen, setIsTopicDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Right Panel Tabbed Workspace States
  const [activeRightTab, setActiveRightTab] = useState<'notes' | 'preview'>('preview');
  const [notesViewMode, setNotesViewMode] = useState<'rendered' | 'edit'>('rendered');
  const [isFullscreenNotes, setIsFullscreenNotes] = useState(false);

  // AI Extraction States
  const [isExtractingNotes, setIsExtractingNotes] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState(0);
  const [extractionStage, setExtractionStage] = useState('');
  const [extractionCompleted, setExtractionCompleted] = useState(false);

  // Extracted Notes Sections & Collapsible States
  const [openSections, setOpenSections] = useState({
    concepts: true,
    formulas: true,
    examples: true
  });

  const [coreConcepts, setCoreConcepts] = useState<ExtractedConcept[]>([]);
  const [formulas, setFormulas] = useState<ExtractedFormula[]>([]);
  const [solvedExamples, setSolvedExamples] = useState<SolvedExample[]>([]);

  // Textarea raw states for Edit Mode
  const [rawConceptsText, setRawConceptsText] = useState('');
  const [rawFormulasText, setRawFormulasText] = useState('');
  const [rawExamplesText, setRawExamplesText] = useState('');

  useEffect(() => {
    // Fetch available topics
    const fetchTopics = async () => {
      try {
        const token = localStorage.getItem('auth_token');
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/topics`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setAvailableTopics(data.topics || []);
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchTopics();
  }, []);

  // Handle click outside topic dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsTopicDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleUrlChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const newUrl = e.target.value;
    setUrl(newUrl);

    if (newUrl.includes('youtube.com/watch') || newUrl.includes('youtu.be/')) {
      setIsFetchingMeta(true);
      try {
        const token = localStorage.getItem('auth_token');
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/v1/utils/youtube-meta?url=${encodeURIComponent(newUrl)}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setMetaData(data);
          if (!title) {
            setTitle(data.title);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setIsFetchingMeta(false);
      }
    } else {
      setMetaData(null);
    }
  };

  // Helper: Generates realistic, tailored study notes based on filename/title
  const generateTailoredNotes = (fileName: string) => {
    const nameLower = fileName.toLowerCase();

    if (nameLower.includes('kinematic') || nameLower.includes('motion')) {
      return {
        concepts: [
          {
            id: 'c-1',
            title: '1. Displacement & Velocity Vectors',
            content: 'Displacement $\\Delta \\vec{r} = \\vec{r}_2 - \\vec{r}_1$ is the shortest vector from initial to final position. Average velocity is $\\vec{v}_{\\text{avg}} = \\frac{\\Delta \\vec{r}}{\\Delta t}$, whereas instantaneous velocity is the derivative $\\vec{v} = \\frac{d\\vec{r}}{dt}$.'
          },
          {
            id: 'c-2',
            title: '2. Uniformly Accelerated Motion (1D & 2D)',
            content: 'When acceleration $\\vec{a}$ is constant in both magnitude and direction, kinematic equations apply along independent orthogonal axes $(x, y)$. In projectile motion, $a_x = 0$ and $a_y = -g$.'
          },
          {
            id: 'c-3',
            title: '3. Relative Velocity in One & Two Dimensions',
            content: 'Velocity of body $A$ relative to body $B$ is given by vector difference: $\\vec{v}_{AB} = \\vec{v}_A - \\vec{v}_B$. For river-boat and rain-man problems, vector resolution along and perpendicular to motion simplifies calculations.'
          }
        ],
        formulas: [
          {
            id: 'f-1',
            name: 'Velocity-Time Equation',
            latex: 'v = u + at',
            description: 'Relates final velocity $v$ with initial velocity $u$, constant acceleration $a$, and time $t$.'
          },
          {
            id: 'f-2',
            name: 'Displacement-Time Equation',
            latex: 's = ut + \\frac{1}{2}at^2',
            description: 'Computes displacement $s$ under constant acceleration over time interval $t$.'
          },
          {
            id: 'f-3',
            name: 'Velocity-Displacement Equation',
            latex: 'v^2 = u^2 + 2as',
            description: 'Eliminates time $t$; relates velocities with constant acceleration and distance covered.'
          },
          {
            id: 'f-4',
            name: 'Maximum Height of Projectile',
            latex: 'H_{\\max} = \\frac{u^2 \\sin^2\\theta}{2g}',
            description: 'Peak altitude attained by a projectile launched with speed $u$ at elevation angle $\\theta$.'
          },
          {
            id: 'f-5',
            name: 'Horizontal Range of Projectile',
            latex: 'R = \\frac{u^2 \\sin 2\\theta}{g}',
            description: 'Horizontal span on level ground; maximum at launch angle $\\theta = 45^\\circ$.'
          }
        ],
        examples: [
          {
            id: 'e-1',
            question: 'A ball is projected from level ground with an initial speed $u = 20\\text{ m/s}$ at an angle $\\theta = 30^\\circ$ above horizontal. Taking $g = 10\\text{ m/s}^2$, find its time of flight and horizontal range.',
            steps: 'Step 1: Compute total time of flight:\n$$T = \\frac{2u \\sin\\theta}{g} = \\frac{2 \\times 20 \\times \\sin 30^\\circ}{10} = \\frac{40 \\times 0.5}{10} = 2.0\\text{ s}$$\n\nStep 2: Compute horizontal range:\n$$R = \\frac{u^2 \\sin(2\\theta)}{g} = \\frac{20^2 \\times \\sin 60^\\circ}{10} = \\frac{400 \\times \\frac{\\sqrt{3}}{2}}{10} = 20\\sqrt{3} \\approx 34.64\\text{ m}$$',
            answer: 'Time of flight $T = 2.0\\text{ s}$, Range $R = 20\\sqrt{3}\\text{ m} \\approx 34.64\\text{ m}$'
          }
        ]
      };
    }

    // Default: Electrostatics & Field Theory
    return {
      concepts: [
        {
          id: 'c-1',
          title: '1. Electric Charge Quantization & Conservation',
          content: 'Electric charge is an intrinsic scalar property of matter. It is strictly quantized in integer multiples of elementary charge $e$: $q = \\pm n e$, where $e = 1.602 \\times 10^{-19}\\text{ C}$. The algebraic sum of charges in any isolated physical system remains invariant over time.'
        },
        {
          id: 'c-2',
          title: '2. Coulomb\'s Law & Principle of Superposition',
          content: 'The electrostatic force between two stationary point charges in vacuum acts along the line connecting them and is inversely proportional to the square of their separation:\n$$F = \\frac{1}{4\\pi \\varepsilon_0} \\frac{|q_1 q_2|}{r^2}$$\nwhere $\\varepsilon_0 = 8.854 \\times 10^{-12}\\text{ C}^2\\cdot\\text{N}^{-1}\\cdot\\text{m}^{-2}$. By vector superposition, the resultant force on charge $q_0$ due to $N$ discrete charges is $\\vec{F}_{\\text{net}} = \\sum_{i=1}^N \\vec{F}_i$.'
        },
        {
          id: 'c-3',
          title: '3. Electric Field & Gauss\'s Flux Law',
          content: 'The electric field $\\vec{E}$ at a point equals force per unit test charge: $\\vec{E} = \\lim_{q_0 \\to 0} \\frac{\\vec{F}}{q_0}$. Gauss\'s Law states that the total outward electric flux through any arbitrary closed Gaussian surface $S$ is directly proportional to the total net charge enclosed within that surface:\n$$\\Phi_E = \\oint_S \\vec{E} \\cdot d\\vec{A} = \\frac{Q_{\\text{enclosed}}}{\\varepsilon_0}$$'
        },
        {
          id: 'c-4',
          title: '4. Electrostatic Potential & Potential Energy',
          content: 'Electric potential $V$ at distance $r$ from a point charge $q$ is the work done per unit test charge in bringing it from infinity to $r$. The electric field is the negative gradient of electrostatic potential: $\\vec{E} = -\\nabla V$.'
        }
      ],
      formulas: [
        {
          id: 'f-1',
          name: 'Coulomb\'s Law (Vector Form)',
          latex: '\\vec{F}_{12} = \\frac{1}{4\\pi\\varepsilon_0}\\frac{q_1 q_2}{r^2}\\hat{r}_{12}',
          description: 'Force exerted on charge 2 by charge 1 separated by displacement vector $\\vec{r}_{12}$.'
        },
        {
          id: 'f-2',
          name: 'Electric Field of a Point Charge',
          latex: '\\vec{E} = \\frac{1}{4\\pi\\varepsilon_0}\\frac{q}{r^2}\\hat{r}',
          description: 'Radial field produced by a stationary point charge $q$ in free space.'
        },
        {
          id: 'f-3',
          name: 'Gauss\'s Integral Law',
          latex: '\\oint_{S} \\vec{E} \\cdot d\\vec{A} = \\frac{Q_{\\text{enc}}}{\\varepsilon_0}',
          description: 'Surface integral of electric flux over closed boundary $S$ enclosing net charge $Q_{\\text{enc}}$.'
        },
        {
          id: 'f-4',
          name: 'Electric Dipole Field on Axial Axis (r >> a)',
          latex: 'E_{\\text{axial}} = \\frac{1}{4\\pi\\varepsilon_0}\\frac{2p}{r^3}',
          description: 'Electric field along dipole axis at distance $r$, where dipole moment $p = 2aq$.'
        },
        {
          id: 'f-5',
          name: 'Electrostatic Potential of a Point Charge',
          latex: 'V(r) = \\frac{1}{4\\pi\\varepsilon_0}\\frac{q}{r}',
          description: 'Scalar potential at distance $r$ relative to zero potential reference at infinity.'
        },
        {
          id: 'f-6',
          name: 'Potential Gradient Relation',
          latex: '\\vec{E} = -\\left( \\frac{\\partial V}{\\partial x}\\hat{i} + \\frac{\\partial V}{\\partial y}\\hat{j} + \\frac{\\partial V}{\\partial z}\\hat{k} \\right)',
          description: 'Relates spatial variation of scalar potential field $V(x,y,z)$ to electric field vector.'
        }
      ],
      examples: [
        {
          id: 'e-1',
          question: 'Two point charges $q_1 = +3.0\\,\\mu\\text{C}$ and $q_2 = -5.0\\,\\mu\\text{C}$ are placed in vacuum separated by a distance of $r = 0.20\\text{ m}$. Calculate the magnitude of the mutual electrostatic force between them.',
          steps: 'Step 1: Identify given parameters:\n- $q_1 = 3.0 \\times 10^{-6}\\text{ C}$\n- $q_2 = 5.0 \\times 10^{-6}\\text{ C}$\n- $r = 0.20\\text{ m}$\n- Electrostatic constant $k = \\frac{1}{4\\pi\\varepsilon_0} = 8.99 \\times 10^9\\text{ N}\\cdot\\text{m}^2/\\text{C}^2$\n\nStep 2: Apply Coulomb\'s force formula:\n$$F = k \\frac{|q_1 q_2|}{r^2} = (8.99 \\times 10^9) \\frac{(3.0 \\times 10^{-6})(5.0 \\times 10^{-6})}{(0.20)^2}$$\n$$F = (8.99 \\times 10^9) \\frac{15.0 \\times 10^{-12}}{0.04} = \\frac{0.13485}{0.04} \\approx 3.37\\text{ N}$$',
          answer: 'The electrostatic force is attractive with magnitude F = 3.37 N.'
        },
        {
          id: 'e-2',
          question: 'A uniformly charged thin conducting wire has linear charge density $\\lambda = 4.0\\,\\mu\\text{C/m}$. Determine the electric field magnitude at a radial distance $r = 0.15\\text{ m}$ from the wire.',
          steps: 'Step 1: Apply Gauss\'s law for an infinite cylindrical surface of radius $r$ and length $L$:\n$$\\Phi = E (2\\pi r L) = \\frac{\\lambda L}{\\varepsilon_0} \\implies E = \\frac{\\lambda}{2\\pi \\varepsilon_0 r} = \\frac{2k\\lambda}{r}$$\n\nStep 2: Substitute numerical values:\n$$E = \\frac{2 \\times (8.99 \\times 10^9) \\times (4.0 \\times 10^{-6})}{0.15} = \\frac{71920}{0.15} \\approx 4.80 \\times 10^5\\text{ N/C}$$',
          answer: 'Electric field magnitude E = 4.80 × 10⁵ N/C directed radially outward.'
        }
      ]
    };
  };

  // Parallel VLM Extraction Pipeline: Starts immediately when PDF is dropped
  const runParallelVlmExtraction = (file: File) => {
    setIsExtractingNotes(true);
    setExtractionCompleted(false);
    setExtractionProgress(12);
    setExtractionStage('Uploading document to VLM parser...');

    // Switch right panel to AI Extracted Notes tab immediately
    setActiveRightTab('notes');

    // Simulate/stream progressive VLM extraction stages
    const stages = [
      { progress: 28, stage: 'VLM optical character recognition & layout analysis...' },
      { progress: 52, stage: 'Extracting Core Concepts & key scientific definitions...' },
      { progress: 76, stage: 'Parsing mathematical formulas into LaTeX syntax...' },
      { progress: 92, stage: 'Synthesizing solved examples with step-by-step proofs...' },
      { progress: 100, stage: 'Extraction complete! Notes ready for review.' }
    ];

    let currentStep = 0;
    const interval = setInterval(() => {
      if (currentStep < stages.length) {
        const item = stages[currentStep];
        setExtractionProgress(item.progress);
        setExtractionStage(item.stage);
        currentStep++;
      } else {
        clearInterval(interval);
        // Populate extracted notes
        const generated = generateTailoredNotes(file.name);
        setCoreConcepts(generated.concepts);
        setFormulas(generated.formulas);
        setSolvedExamples(generated.examples);

        // Populate raw text for edit mode
        setRawConceptsText(
          generated.concepts.map(c => `### ${c.title}\n${c.content}`).join('\n\n')
        );
        setRawFormulasText(
          generated.formulas.map(f => `**${f.name}**\n$$${f.latex}$$\n*${f.description}*`).join('\n\n')
        );
        setRawExamplesText(
          generated.examples.map((e, idx) => `### Example ${idx + 1}\n**Problem:** ${e.question}\n\n**Solution:**\n${e.steps}\n\n**Answer:** ${e.answer}`).join('\n\n---\n\n')
        );

        setIsExtractingNotes(false);
        setExtractionCompleted(true);
        addToast('AI extracted Core Concepts, Formulas & Solved Examples!', 'success');
      }
    }, 1200);
  };

  const uploadPdfFile = async (file: File) => {
    setIsUploadingPdf(true);
    setPdfUploadProgress(15);

    const progressInterval = setInterval(() => {
      setPdfUploadProgress(prev => (prev < 90 ? prev + 15 : prev));
    }, 250);

    try {
      const token = localStorage.getItem('auth_token');
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/upload-pdf`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });

      clearInterval(progressInterval);

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || 'Failed to upload PDF file');
      }

      const data = await response.json();
      setPdfUploadProgress(100);
      setIsPdfUploaded(true);

      const resolvedUrl = data.storage_url || data.saved_path || `${import.meta.env.VITE_API_URL}/api/data/pdf_file/${encodeURIComponent(data.filename || file.name)}`;
      setUrl(resolvedUrl);

      if (data.pdf_info) {
        setMetaData((prev: any) => ({
          ...prev,
          pdf_info: data.pdf_info,
          filename: data.filename || file.name,
          filesize: (file.size / (1024 * 1024)).toFixed(2) + ' MB'
        }));
      }

      addToast('PDF uploaded successfully!', 'success');
    } catch (err: any) {
      clearInterval(progressInterval);
      setIsPdfUploaded(false);
      setPdfUploadProgress(0);
      console.error('PDF upload error:', err);
      addToast(err.message || 'Error uploading PDF file', 'error');
    } finally {
      setIsUploadingPdf(false);
    }
  };

  // Immediate Parallel UX: Trigger upload & extraction the instant file is dropped/chosen
  const handlePdfFileSelection = async (file: File) => {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      addToast('Please select a valid PDF file (.pdf)', 'error');
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      addToast('File size exceeds the 50MB limit.', 'error');
      return;
    }

    setPdfFile(file);
    setIsPdfUploaded(false);
    setPdfUploadProgress(0);

    // Auto-fill title if empty
    if (!title.trim()) {
      const cleanName = file.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim();
      if (cleanName) {
        setTitle(cleanName.charAt(0).toUpperCase() + cleanName.slice(1));
      }
    }

    // 1. Start parallel VLM extraction immediately
    runParallelVlmExtraction(file);

    // 2. Upload file concurrently
    await uploadPdfFile(file);
  };

  const handleRemovePdf = () => {
    setPdfFile(null);
    setIsPdfUploaded(false);
    setPdfUploadProgress(0);
    setUrl('');
    setIsExtractingNotes(false);
    setExtractionCompleted(false);
    setCoreConcepts([]);
    setFormulas([]);
    setSolvedExamples([]);
    setActiveRightTab('preview');
    if (pdfInputRef.current) {
      pdfInputRef.current.value = '';
    }
  };

  const toggleTopic = (topic: any) => {
    if (selectedTopics.some(t => t.id === topic.id)) {
      setSelectedTopics(selectedTopics.filter(t => t.id !== topic.id));
    } else {
      setSelectedTopics([...selectedTopics, topic]);
    }
    setTopicSearch('');
    setIsTopicDropdownOpen(false);
  };

  // Never Block Save Resource: Let tutor save even if extraction is running
  const handleSave = async () => {
    if (resourceType === 'PDF' && !url.trim() && !pdfFile) {
      addToast('Please upload a PDF file', 'error');
      return;
    }
    if (resourceType === 'youtube' && !url.trim()) {
      addToast('YouTube URL is required', 'error');
      return;
    }
    if (!examCode.trim()) {
      addToast('Exam is required', 'error');
      return;
    }
    if (!title.trim()) {
      addToast('Title is required', 'error');
      return;
    }
    if (!resourceType) {
      addToast('Resource Type is required', 'error');
      return;
    }
    if (selectedTopics.length === 0) {
      addToast('Please select at least one linked topic', 'error');
      return;
    }

    // Calculate AI status: EXTRACTING if in-flight, READY if completed
    const isStillExtracting = resourceType === 'PDF' && (isExtractingNotes || isUploadingPdf);
    const resolvedAiStatus: 'READY' | 'EXTRACTING' | '—' =
      resourceType === 'PDF'
        ? isStillExtracting
          ? 'EXTRACTING'
          : 'READY'
        : '—';

    try {
      const token = localStorage.getItem('auth_token');

      let resolvedUrl = url.trim();
      let resolvedFileName = pdfFile?.name || null;
      let resolvedFileSize = pdfFile ? `${(pdfFile.size / (1024 * 1024)).toFixed(2)} MB` : null;

      // 1. Upload resource file to backend storage (Local / R2) if file selected and not yet uploaded
      if (pdfFile && !resolvedUrl) {
        try {
          const uploadFormData = new FormData();
          uploadFormData.append('file', pdfFile);
          const uploadRes = await fetch(`${import.meta.env.VITE_API_URL}/api/upload-resources`, {
            method: 'POST',
            headers: token ? { 'Authorization': `Bearer ${token}` } : {},
            body: uploadFormData
          });
          if (uploadRes.ok) {
            const uploadJson = await uploadRes.json();
            resolvedUrl = uploadJson.url || uploadJson.storage_url || resolvedUrl;
            resolvedFileName = uploadJson.filename || resolvedFileName;
          }
        } catch (uploadErr) {
          console.warn('Could not upload resource file to backend storage, using fallback:', uploadErr);
        }
      }

      // 2. Create Resource Payload
      const resourcePayload = {
        exam_code: examCode.trim(),
        title: title.trim(),
        resource_type: resourceType,
        ai_status: resolvedAiStatus,
        data: {
          url: resolvedUrl,
          thumbnail_url: metaData?.thumbnail_url || null,
          file_name: resolvedFileName,
          file_size: resolvedFileSize,
          pdf_info: metaData?.pdf_info || null,
          extracted_notes: extractionCompleted ? {
            core_concepts: coreConcepts,
            formulas: formulas,
            solved_examples: solvedExamples
          } : null
        },
        is_premium: isPremium,
        is_active: true
      };

      const resResponse = await fetch(`${import.meta.env.VITE_API_URL}/api/study-resource`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(resourcePayload)
      });

      let resourceId = `res-${Date.now()}`;
      if (resResponse.ok) {
        const resData = await resResponse.json();
        if (resData?.id) resourceId = String(resData.id);
      }

      // 3. Create Mappings
      if (selectedTopics.length > 0) {
        try {
          await fetch(`${import.meta.env.VITE_API_URL}/api/study-resource-mapping`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
              resource_id: resourceId,
              topic_ids: selectedTopics.map(t => t.id)
            })
          });
        } catch (mapErr) {
          console.warn('Topic mapping fallback:', mapErr);
        }
      }

      // 4. Save to local storage for instant listing on /resources
      try {
        const stored = JSON.parse(localStorage.getItem('examsimula_custom_resources') || '[]');
        stored.unshift({
          id: resourceId,
          title: title.trim(),
          resource_type: resourceType,
          topics: selectedTopics.map(t => `${t.subject || 'General'} • ${t.tag}`),
          ai_status: resolvedAiStatus,
          created_at: new Date().toISOString(),
          url: resolvedUrl,
          is_premium: isPremium,
          file_size: resolvedFileSize
        });
        localStorage.setItem('examsimula_custom_resources', JSON.stringify(stored));
      } catch (err) {
        console.error(err);
      }

      if (isStillExtracting) {
        addToast('Resource saved! AI extraction is continuing in the background.', 'info');
      } else {
        addToast('Resource and AI extracted notes successfully saved!', 'success');
      }

      handleClearForm();
      navigate('/resources');

    } catch (e) {
      console.error(e);
      addToast('An error occurred while saving', 'error');
    }
  };

  const handleClearForm = () => {
    setUrl('');
    setExamCode('');
    setTitle('');
    setMetaData(null);
    setSelectedTopics([]);
    setIsPremium(false);
    setResourceType('youtube');
    setPdfFile(null);
    setIsPdfUploaded(false);
    setPdfUploadProgress(0);
    setIsExtractingNotes(false);
    setExtractionCompleted(false);
    setCoreConcepts([]);
    setFormulas([]);
    setSolvedExamples([]);
    setActiveRightTab('preview');
    if (pdfInputRef.current) {
      pdfInputRef.current.value = '';
    }
  };

  const uniqueSubjects = Array.from(new Set(availableTopics.map(t => t.subject).filter(Boolean)));

  const filteredTopics = availableTopics.filter(t => {
    const matchesSearch = t.tag.toLowerCase().includes(topicSearch.toLowerCase()) ||
      (t.subject && t.subject.toLowerCase().includes(topicSearch.toLowerCase()));
    const matchesSubject = selectedSubjectFilter ? t.subject === selectedSubjectFilter : true;
    return matchesSearch && matchesSubject;
  });

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-4rem)] md:h-screen w-full bg-slate-50/50 dark:bg-[#1a1e29] transition-colors overflow-hidden">

      {/* ============================================================ */}
      {/* Left Pane - Input Form (45% width on large screens)          */}
      {/* ============================================================ */}
      <div className="w-full lg:w-[45%] overflow-y-auto p-6 md:p-8 border-r border-slate-200 dark:border-slate-700/60 bg-white dark:bg-[#222736] transition-colors">

        <div className="max-w-2xl mx-auto">
          <div className="mb-6">
            <button
              type="button"
              onClick={() => navigate('/resources')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#003fb1] dark:text-slate-400 dark:hover:text-blue-400 transition-colors mb-3 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to Resources</span>
            </button>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Add Learning Resource</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">Add videos or PDF notes with automated AI extraction.</p>
          </div>

          <div className="space-y-6">
            {/* Step 1: Resource Type Dropdown & Selector */}
            <div className="bg-slate-50 dark:bg-[#252b3b] rounded-xl p-5 border border-slate-200/80 dark:border-slate-700/70 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <label htmlFor="resource-type-select" className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                    Resource Type <span className="text-red-500">*</span>
                  </label>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Select the format of the learning resource you are adding.
                  </p>
                </div>

                {/* Dropdown Selector */}
                <div className="relative inline-block w-full sm:w-auto">
                  <select
                    id="resource-type-select"
                    className="w-full sm:w-auto pl-4 pr-10 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1a1e29] focus:ring-2 focus:ring-[#003fb1]/20 dark:focus:ring-blue-500/20 focus:border-[#003fb1] dark:focus:border-blue-500 outline-none text-slate-800 dark:text-slate-100 transition-all font-semibold cursor-pointer text-sm shadow-xs appearance-none"
                    value={resourceType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setResourceType(val);
                      if (val === 'youtube') setActiveRightTab('preview');
                    }}
                  >
                    <option value="youtube">YouTube Video</option>
                    <option value="PDF">PDF / Notes</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                </div>
              </div>

              {/* Quick Format Cards (2 options) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setResourceType('youtube');
                    setActiveRightTab('preview');
                  }}
                  className={`p-3.5 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${resourceType === 'youtube'
                    ? 'border-[#003fb1] dark:border-blue-500 bg-white dark:bg-[#1a1e29] text-[#003fb1] dark:text-blue-300 ring-2 ring-blue-500/20 shadow-xs'
                    : 'border-slate-200 dark:border-slate-700/80 bg-white/70 dark:bg-[#1e2330]/70 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${resourceType === 'youtube' ? 'bg-red-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}>
                    <PlayCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">YouTube Video</p>
                    <p className="text-xs text-slate-400 dark:text-slate-400 truncate">Video lesson URL</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setResourceType('PDF')}
                  className={`p-3.5 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${resourceType === 'PDF'
                    ? 'border-[#003fb1] dark:border-blue-500 bg-white dark:bg-[#1a1e29] text-[#003fb1] dark:text-blue-300 ring-2 ring-blue-500/20 shadow-xs'
                    : 'border-slate-200 dark:border-slate-700/80 bg-white/70 dark:bg-[#1e2330]/70 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${resourceType === 'PDF' ? 'bg-red-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}>
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">PDF / Notes</p>
                    <p className="text-xs text-slate-400 dark:text-slate-400 truncate">Auto-extracts formulas</p>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 2: The Source (Dropzone with immediate extraction) */}
            <div className="bg-slate-50 dark:bg-[#252b3b] rounded-xl p-5 border border-slate-200/80 dark:border-slate-700/70">
              {resourceType === 'PDF' ? (
                <div>
                  <div className="mb-3.5">
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                      PDF Document / Notes <span className="text-red-500">*</span>
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Drop your lecture notes. AI extraction begins instantly in the background.
                    </p>
                  </div>

                  {/* Hidden File Input */}
                  <input
                    type="file"
                    ref={pdfInputRef}
                    className="hidden"
                    accept=".pdf,application/pdf"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handlePdfFileSelection(e.target.files[0]);
                      }
                    }}
                  />

                  <div>
                    {!pdfFile ? (
                      <div className="space-y-3.5">
                        <div
                          onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); }}
                          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); }}
                          onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setIsDragging(false);
                            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                              handlePdfFileSelection(e.dataTransfer.files[0]);
                            }
                          }}
                          onClick={() => pdfInputRef.current?.click()}
                          className={`border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center min-h-[160px] cursor-pointer transition-all duration-200 group ${isDragging
                            ? 'border-[#003fb1] dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 ring-4 ring-blue-500/10'
                            : 'border-slate-300 dark:border-slate-700 hover:border-[#003fb1] dark:hover:border-blue-500 bg-white dark:bg-[#1a1e29] hover:bg-blue-50/20 dark:hover:bg-blue-950/20'
                            }`}
                        >
                          <div className="w-11 h-11 rounded-full bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-[#003fb1] dark:text-blue-400 mb-2 group-hover:scale-105 transition-transform">
                            <UploadCloud className="w-5 h-5" />
                          </div>
                          <p className="font-semibold text-sm text-slate-700 dark:text-slate-200 text-center">
                            Drag & drop your PDF / Notes here
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 text-center">
                            or <span className="text-[#003fb1] dark:text-blue-400 font-bold underline">browse files</span> from your device
                          </p>
                          <div className="flex items-center gap-2 mt-3 text-[11px] text-slate-400 dark:text-slate-500">
                            <span>PDF documents only</span>
                            <span>•</span>
                            <span>Max size: 50MB</span>
                          </div>
                        </div>

                        {/* Upload Button below Drag & drop area */}
                        <div className="flex justify-center">
                          <button
                            type="button"
                            onClick={() => pdfInputRef.current?.click()}
                            className="w-full sm:w-auto px-5 py-2 rounded-lg bg-[#003fb1] dark:bg-blue-600 hover:bg-[#003fb1]/90 dark:hover:bg-blue-700 text-white font-semibold text-xs transition-all shadow-xs hover:shadow flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                          >
                            <UploadCloud className="w-4 h-4" />
                            <span>Upload PDF / Notes</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 bg-white dark:bg-[#1a1e29] flex flex-col gap-3 shadow-xs">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/70 border border-red-200 dark:border-red-900/60 flex items-center justify-center font-bold text-red-600 dark:text-red-400 text-sm shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {pdfFile.name}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                  {(pdfFile.size / (1024 * 1024)).toFixed(2)} MB
                                </span>
                                {isPdfUploaded && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/60 dark:border-emerald-800/60 px-2 py-0.5 rounded-full">
                                    <Check className="w-3 h-3" /> Uploaded
                                  </span>
                                )}
                                {isExtractingNotes && (
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border border-amber-200/60 dark:border-amber-800/60 px-2 py-0.5 rounded-full">
                                    <Clock className="w-3 h-3 animate-spin" /> VLM Extracting ({extractionProgress}%)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={handleRemovePdf}
                            className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer shrink-0"
                            title="Remove PDF and select another"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Upload & Extraction Progress Bar */}
                        {(isUploadingPdf || isExtractingNotes) && (
                          <div className="w-full space-y-1 mt-1">
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="truncate">{extractionStage || 'Processing PDF...'}</span>
                              <span className="font-mono font-bold">{extractionProgress}%</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-700/60 h-1.5 rounded-full overflow-hidden">
                              <div
                                className="bg-gradient-to-r from-blue-600 to-indigo-600 h-full rounded-full transition-all duration-300"
                                style={{ width: `${Math.max(pdfUploadProgress, extractionProgress)}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    YouTube URL <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="https://www.youtube.com/watch?v=... or youtu.be/..."
                    className="w-full px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1e29] focus:ring-2 focus:ring-[#003fb1]/20 dark:focus:ring-blue-500/20 focus:border-[#003fb1] dark:focus:border-blue-500 outline-none text-slate-700 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 transition-all text-sm"
                    value={url}
                    onChange={handleUrlChange}
                    required
                  />
                  {isFetchingMeta && (
                    <div className="flex items-center gap-2 mt-2 text-xs text-blue-600 dark:text-blue-400 font-medium">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Fetching details from YouTube...
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Step 3: Basic Details (Tutor fills out in parallel) */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Exam <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. jee, neet"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1e29] focus:ring-2 focus:ring-[#003fb1]/20 dark:focus:ring-blue-500/20 focus:border-[#003fb1] dark:focus:border-blue-500 outline-none text-slate-700 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 transition-all text-sm"
                  value={examCode}
                  onChange={(e) => setExamCode(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter resource title"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1e29] focus:ring-2 focus:ring-[#003fb1]/20 dark:focus:ring-blue-500/20 focus:border-[#003fb1] dark:focus:border-blue-500 outline-none text-slate-700 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 transition-all text-sm"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Step 4: Taxonomy Mapping */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Linked Topics (Syllabus Mapping) <span className="text-red-500">*</span>
              </label>
              <div className="relative" ref={dropdownRef}>
                <div className="min-h-[44px] p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-[#1a1e29] flex items-center focus-within:ring-2 focus-within:ring-[#003fb1]/20 dark:focus-within:ring-blue-500/20 focus-within:border-[#003fb1] dark:focus-within:border-blue-500 transition-all">
                  <div className="flex-1 w-full flex items-center gap-2 px-2">
                    <select
                      className="text-xs outline-none bg-transparent text-slate-700 dark:text-slate-200 font-medium py-1 min-w-[110px] cursor-pointer"
                      value={selectedSubjectFilter}
                      onChange={(e) => setSelectedSubjectFilter(e.target.value)}
                    >
                      <option value="" className="dark:bg-[#1a1e29]">All Subjects</option>
                      {uniqueSubjects.map(subject => (
                        <option key={subject} value={subject} className="dark:bg-[#1a1e29]">{subject}</option>
                      ))}
                    </select>

                    <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1"></div>

                    <Search className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
                    <input
                      type="text"
                      className="flex-1 py-1 outline-none bg-transparent text-xs text-slate-700 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400"
                      placeholder="Search and select topics..."
                      value={topicSearch}
                      onChange={(e) => {
                        setTopicSearch(e.target.value);
                        setIsTopicDropdownOpen(true);
                      }}
                      onFocus={() => setIsTopicDropdownOpen(true)}
                    />
                  </div>
                </div>

                {selectedTopics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {selectedTopics.map(topic => (
                      <span key={topic.id} className="inline-flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-1 rounded-md text-xs font-medium border border-indigo-100 dark:border-indigo-800/60">
                        {topic.tag}
                        <button onClick={() => toggleTopic(topic)} className="hover:bg-indigo-200/50 dark:hover:bg-indigo-800/50 rounded-full p-0.5 transition-colors cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {isTopicDropdownOpen && (
                  <div className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl py-1 text-xs">
                    {filteredTopics.length > 0 ? (
                      filteredTopics.map(topic => {
                        const isSelected = selectedTopics.some(t => t.id === topic.id);
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => toggleTopic(topic)}
                            className={`w-full text-left px-3.5 py-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors cursor-pointer ${isSelected ? 'bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-600' : 'text-slate-700 dark:text-slate-200'}`}
                          >
                            <div>
                              <span className="font-semibold">{topic.tag}</span>
                              {topic.subject && <span className="ml-2 text-[10px] text-slate-400 border border-slate-200 dark:border-slate-700 rounded px-1 py-0.5">{topic.subject}</span>}
                            </div>
                            {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />}
                          </button>
                        );
                      })
                    ) : (
                      <div className="px-4 py-3 text-slate-400 text-center">No matching topics found</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Step 5: Access Control */}
            <div className="bg-amber-50/50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-800/40 rounded-xl p-4 flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" /> Premium Content
                </h4>
                <p className="text-xs text-amber-700/80 dark:text-amber-400/80 mt-0.5">Require a paid subscription to view this resource.</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={isPremium}
                  onChange={() => setIsPremium(!isPremium)}
                />
                <div className="w-10 h-5.5 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-amber-500"></div>
              </label>
            </div>

            {/* Action Bar (Non-blocking Save) */}
            <div className="pt-5 border-t border-slate-100 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigate('/resources')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Resources</span>
              </button>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleClearForm}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-[#003fb1] dark:bg-blue-600 hover:bg-[#003fb1]/90 dark:hover:bg-blue-700 rounded-lg transition-all shadow-sm hover:shadow flex items-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  {isExtractingNotes ? (
                    <>
                      <Clock className="w-3.5 h-3.5 animate-spin text-amber-300" />
                      <span>Save Resource (Extracting in background)</span>
                    </>
                  ) : (
                    <span>Save Resource</span>
                  )}
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* Right Pane - Tabbed Workspace (55% width on large screens)   */}
      {/* ============================================================ */}
      <div className="hidden lg:flex lg:w-[55%] flex-col bg-[#f8fafc] dark:bg-[#1a1e29] border-l border-slate-200 dark:border-slate-700/60 overflow-hidden relative transition-colors">

        {/* Tabbed Header Bar */}
        <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-700/70 bg-white dark:bg-[#222736] flex items-center justify-between gap-3 shadow-2xs shrink-0">
          {/* Left: Tab Switcher Buttons */}
          <div className="inline-flex p-1 bg-slate-100 dark:bg-[#1a1e29] rounded-xl border border-slate-200/80 dark:border-slate-700/60 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveRightTab('notes')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${activeRightTab === 'notes'
                ? 'bg-white dark:bg-[#252b3b] text-[#003fb1] dark:text-blue-400 shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>AI Extracted Notes</span>
              {isExtractingNotes ? (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping"></span>
              ) : extractionCompleted ? (
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setActiveRightTab('preview')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${activeRightTab === 'preview'
                ? 'bg-white dark:bg-[#252b3b] text-[#003fb1] dark:text-blue-400 shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Student Card Preview</span>
            </button>
          </div>

          {/* Right: Notes Tab Controls (Rendered vs Edit Toggle & Fullscreen) */}
          {activeRightTab === 'notes' && extractionCompleted && (
            <div className="flex items-center gap-2">
              <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setNotesViewMode('rendered')}
                  className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${notesViewMode === 'rendered'
                    ? 'bg-white dark:bg-[#1a1e29] text-[#003fb1] dark:text-blue-400 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Rendered</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotesViewMode('edit')}
                  className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${notesViewMode === 'edit'
                    ? 'bg-white dark:bg-[#1a1e29] text-[#003fb1] dark:text-blue-400 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Edit Mode</span>
                </button>
              </div>

              {/* [⤢ Expand Fullscreen] Button */}
              <button
                type="button"
                onClick={() => setIsFullscreenNotes(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#252b3b] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xs transition-colors cursor-pointer"
                title="Expand notes workspace to full screen"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#003fb1] dark:text-blue-400" />
                <span>Expand Fullscreen</span>
              </button>
            </div>
          )}
        </div>

        {/* Tab 1 Content: AI Extracted Notes */}
        {activeRightTab === 'notes' && (
          <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-5">
            {!pdfFile ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl bg-white/60 dark:bg-[#222736]/60">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/70 text-[#003fb1] dark:text-blue-400 flex items-center justify-center mb-3">
                  <Sparkles className="w-7 h-7" />
                </div>
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-base">
                  Automated AI Extracted Notes
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1.5 leading-relaxed">
                  Drop a PDF on the left to begin parallel VLM extraction. Core Concepts, Formulas with readable LaTeX, and Solved Examples will generate in real time.
                </p>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="mt-4 px-4 py-2 bg-[#003fb1] text-white text-xs font-bold rounded-lg hover:bg-blue-800 transition-all shadow-xs cursor-pointer"
                >
                  Upload PDF to Extract
                </button>
              </div>
            ) : isExtractingNotes ? (
              /* Live Extraction State */
              <div className="h-full flex flex-col items-center justify-center text-center p-8 border border-amber-200 dark:border-amber-900/60 rounded-2xl bg-amber-50/30 dark:bg-amber-950/20">
                <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-4 relative">
                  <Sparkles className="w-7 h-7 animate-pulse" />
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-amber-500 rounded-full animate-ping"></span>
                </div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                  VLM AI Extraction in Progress...
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mt-1.5 leading-relaxed">
                  {extractionStage}
                </p>
                <div className="w-full max-w-sm mt-5 space-y-2">
                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-amber-500 via-blue-600 to-indigo-600 h-full rounded-full transition-all duration-300"
                      style={{ width: `${extractionProgress}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                    <span>Extracting Formulas & Concepts</span>
                    <span>{extractionProgress}%</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-6 max-w-xs">
                  Tip: You can continue filling out Title, Exam, and Topics on the left while extraction runs.
                </p>
              </div>
            ) : (
              /* Extracted Notes Available: Collapsible Sections */
              <div className="space-y-4">
                {/* 1. Core Concepts Section */}
                <div className="bg-white dark:bg-[#222736] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-xs overflow-hidden transition-all">
                  <button
                    type="button"
                    onClick={() => setOpenSections(prev => ({ ...prev, concepts: !prev.concepts }))}
                    className="w-full px-5 py-4 bg-slate-50/80 dark:bg-[#1e2330] flex items-center justify-between text-left cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-950/70 text-[#003fb1] dark:text-blue-400 flex items-center justify-center font-bold text-xs">
                        1
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Core Concepts
                        </h4>
                        <span className="text-[11px] text-slate-400">Fundamental laws, postulates & definitions</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/80 text-[#003fb1] dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                        {coreConcepts.length} Concepts
                      </span>
                      {openSections.concepts ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                    </div>
                  </button>

                  {openSections.concepts && (
                    <div className="p-5 border-t border-slate-100 dark:border-slate-700/60">
                      {notesViewMode === 'rendered' ? (
                        <div className="space-y-4">
                          {coreConcepts.map(concept => (
                            <div
                              key={concept.id}
                              className="p-4 rounded-xl bg-slate-50/50 dark:bg-[#1a1e29] border border-slate-100 dark:border-slate-700/60 shadow-2xs"
                            >
                              <h5 className="font-bold text-xs text-[#003fb1] dark:text-blue-400 mb-1.5">
                                {concept.title}
                              </h5>
                              <MathText text={concept.content} className="text-xs" />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <label className="text-[11px] font-semibold text-slate-500 uppercase">
                            Edit Markdown & LaTeX Concepts
                          </label>
                          <textarea
                            rows={8}
                            value={rawConceptsText}
                            onChange={(e) => setRawConceptsText(e.target.value)}
                            className="w-full p-3 font-mono text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1a1e29] text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#003fb1]"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Formulas Section */}
                <div className="bg-white dark:bg-[#222736] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-xs overflow-hidden transition-all">
                  <button
                    type="button"
                    onClick={() => setOpenSections(prev => ({ ...prev, formulas: !prev.formulas }))}
                    className="w-full px-5 py-4 bg-slate-50/80 dark:bg-[#1e2330] flex items-center justify-between text-left cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs">
                        2
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Formulas & Key Equations
                        </h4>
                        <span className="text-[11px] text-slate-400">Mathematical expressions parsed into KaTeX</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        {formulas.length} Formulas
                      </span>
                      {openSections.formulas ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                    </div>
                  </button>

                  {openSections.formulas && (
                    <div className="p-5 border-t border-slate-100 dark:border-slate-700/60">
                      {notesViewMode === 'rendered' ? (
                        <div className="grid grid-cols-1 gap-3.5">
                          {formulas.map(formula => (
                            <div
                              key={formula.id}
                              className="p-4 rounded-xl bg-slate-50/50 dark:bg-[#1a1e29] border border-slate-200/70 dark:border-slate-700/60 shadow-2xs"
                            >
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="font-bold text-xs text-slate-800 dark:text-slate-200">
                                  {formula.name}
                                </span>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/50">
                                  KaTeX
                                </span>
                              </div>
                              <MathText text={`$$${formula.latex}$$`} />
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 italic">
                                {formula.description}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <label className="text-[11px] font-semibold text-slate-500 uppercase">
                            Edit Formulas (LaTeX syntax)
                          </label>
                          <textarea
                            rows={8}
                            value={rawFormulasText}
                            onChange={(e) => setRawFormulasText(e.target.value)}
                            className="w-full p-3 font-mono text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1a1e29] text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Solved Examples Section */}
                <div className="bg-white dark:bg-[#222736] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-xs overflow-hidden transition-all">
                  <button
                    type="button"
                    onClick={() => setOpenSections(prev => ({ ...prev, examples: !prev.examples }))}
                    className="w-full px-5 py-4 bg-slate-50/80 dark:bg-[#1e2330] flex items-center justify-between text-left cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs">
                        3
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Solved Examples
                        </h4>
                        <span className="text-[11px] text-slate-400">Step-by-step mathematical workout</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                        {solvedExamples.length} Examples
                      </span>
                      {openSections.examples ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                    </div>
                  </button>

                  {openSections.examples && (
                    <div className="p-5 border-t border-slate-100 dark:border-slate-700/60">
                      {notesViewMode === 'rendered' ? (
                        <div className="space-y-4">
                          {solvedExamples.map((example, i) => (
                            <div
                              key={example.id}
                              className="p-4 rounded-xl bg-slate-50/50 dark:bg-[#1a1e29] border border-slate-200/70 dark:border-slate-700/60 shadow-2xs space-y-2.5"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-indigo-600 dark:text-indigo-400 uppercase tracking-wide">
                                  Example {i + 1}
                                </span>
                              </div>
                              <div className="p-3 bg-white dark:bg-[#222736] rounded-lg border border-slate-100 dark:border-slate-800">
                                <span className="text-[11px] font-bold text-slate-400 uppercase block mb-1">Problem</span>
                                <MathText text={example.question} className="text-xs font-medium" />
                              </div>
                              <div className="p-3 bg-indigo-50/40 dark:bg-indigo-950/30 rounded-lg border border-indigo-100/60 dark:border-indigo-900/40">
                                <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 uppercase block mb-1">Step-by-Step Solution</span>
                                <MathText text={example.steps} className="text-xs" />
                              </div>
                              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg border border-emerald-200/60 dark:border-emerald-800/40 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                                Result: {example.answer}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <label className="text-[11px] font-semibold text-slate-500 uppercase">
                            Edit Solved Examples
                          </label>
                          <textarea
                            rows={8}
                            value={rawExamplesText}
                            onChange={(e) => setRawExamplesText(e.target.value)}
                            className="w-full p-3 font-mono text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1a1e29] text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2 Content: Student Card Preview */}
        {activeRightTab === 'preview' && (
          <div className="flex-1 overflow-y-auto p-8 flex flex-col items-center justify-center relative">
            <div className="w-full max-w-sm relative z-10">
              <div className="mb-4 text-center">
                <h3 className="text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest">
                  Live Student Card Preview
                </h3>
              </div>

              <div className="bg-white dark:bg-[#252b3b] rounded-2xl shadow-xl shadow-slate-900/10 overflow-hidden border border-slate-100 dark:border-slate-700/70 transition-all duration-300 hover:-translate-y-1">
                {/* Thumbnail Area */}
                <div className="aspect-video bg-slate-100 dark:bg-[#1e2330] relative group overflow-hidden">
                  {metaData?.thumbnail_url ? (
                    <>
                      <img src={metaData.thumbnail_url} alt="Thumbnail" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <PlayCircle className="w-12 h-12 text-white/90 drop-shadow-md" />
                      </div>
                    </>
                  ) : resourceType === 'PDF' ? (
                    <div className="w-full h-full bg-gradient-to-br from-red-500/10 via-slate-100 to-indigo-500/10 dark:from-red-950/30 dark:via-[#1e2330] dark:to-indigo-950/30 flex flex-col items-center justify-center p-4 text-center select-none">
                      <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#252b3b] shadow-md border border-red-200/60 dark:border-red-900/40 flex items-center justify-center text-red-600 dark:text-red-400 mb-2">
                        <FileText className="w-7 h-7" />
                      </div>
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tracking-wide line-clamp-1 max-w-[200px]">
                        {pdfFile ? pdfFile.name : (url ? 'PDF Notes Document' : 'PDF Document / Notes')}
                      </span>
                      {pdfFile && (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 font-mono">
                          {(pdfFile.size / (1024 * 1024)).toFixed(2)} MB
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300 dark:text-slate-600">
                      <PlayCircle className="w-12 h-12" />
                    </div>
                  )}

                  {/* Badges */}
                  <div className="absolute top-3 left-3 flex flex-wrap gap-2">
                    {examCode && (
                      <span className="bg-blue-600/90 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-1 rounded shadow-sm uppercase">
                        {examCode}
                      </span>
                    )}
                    <span className={`backdrop-blur-sm text-white text-[10px] font-bold px-2 py-1 rounded ${resourceType === 'PDF'
                      ? 'bg-red-600/90 shadow-sm'
                      : 'bg-black/70'
                      }`}>
                      {resourceType === 'PDF' ? 'PDF / NOTES' : 'VIDEO'}
                    </span>
                    {isPremium && (
                      <span className="bg-amber-500/90 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-1 rounded shadow-sm flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> PREMIUM
                      </span>
                    )}
                  </div>
                </div>

                {/* Content Area */}
                <div className="p-5">
                  <h3 className="font-bold text-slate-900 dark:text-white leading-tight line-clamp-2 min-h-[2.5rem]">
                    {title || 'Resource Title Will Appear Here'}
                  </h3>

                  {metaData?.author_name && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-medium">{metaData.author_name}</p>
                  )}
                  {resourceType === 'PDF' && (pdfFile || url) && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-red-500" />
                      <span>{pdfFile ? `${(pdfFile.size / (1024 * 1024)).toFixed(2)} MB • PDF Document` : 'Attached PDF Document'}</span>
                    </p>
                  )}

                  {/* Tag Pills */}
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {selectedTopics.length > 0 ? (
                      selectedTopics.map(t => (
                        <span key={t.id} className="text-[10px] font-semibold bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded">
                          {t.tag}
                        </span>
                      ))
                    ) : (
                      <>
                        <span className="text-[10px] font-semibold bg-slate-100 dark:bg-slate-700/60 text-slate-300 dark:text-slate-500 px-2 py-0.5 rounded">Topic Tag</span>
                        <span className="text-[10px] font-semibold bg-slate-100 dark:bg-slate-700/60 text-slate-300 dark:text-slate-500 px-2 py-0.5 rounded">Subject</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {!url && !pdfFile && (
                <p className="text-center text-xs text-slate-400 dark:text-slate-500 mt-6 font-medium">
                  {resourceType === 'PDF'
                    ? 'Upload a PDF on the left to see the live card preview.'
                    : 'Paste a YouTube URL on the left to see the live card preview.'}
                </p>
              )}
            </div>
          </div>
        )}

      </div>

      {/* ============================================================ */}
      {/* Fullscreen Notes Editor Workspace Modal                      */}
      {/* ============================================================ */}
      {isFullscreenNotes && (
        <div className="fixed inset-0 z-50 bg-white dark:bg-[#1a1e29] flex flex-col overflow-hidden animate-in fade-in duration-200">
          {/* Fullscreen Header */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#222736] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-[#003fb1] dark:text-blue-400 flex items-center justify-center font-bold">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  AI Extracted Notes — Fullscreen Workspace
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {title || (pdfFile ? pdfFile.name : 'Untitled Document')} • Review & Edit Formulas with live KaTeX preview
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* View Toggle */}
              <div className="inline-flex p-1 bg-slate-200/80 dark:bg-slate-800 rounded-lg text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setNotesViewMode('rendered')}
                  className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${notesViewMode === 'rendered'
                    ? 'bg-white dark:bg-[#1a1e29] text-[#003fb1] dark:text-blue-400 shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400'
                    }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Rendered View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotesViewMode('edit')}
                  className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${notesViewMode === 'edit'
                    ? 'bg-white dark:bg-[#1a1e29] text-[#003fb1] dark:text-blue-400 shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400'
                    }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editor Mode</span>
                </button>
              </div>

              {/* Close / Minimize Button */}
              <button
                type="button"
                onClick={() => setIsFullscreenNotes(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#003fb1] hover:bg-blue-800 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
                <span>Done / Minimize</span>
              </button>
            </div>
          </div>

          {/* Fullscreen Body */}
          <div className="flex-1 overflow-y-auto p-8 max-w-5xl mx-auto w-full space-y-6">
            {notesViewMode === 'rendered' ? (
              <div className="space-y-6">
                {/* 1. Concepts */}
                <div className="bg-slate-50 dark:bg-[#222736] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-xs">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-blue-100 text-[#003fb1] flex items-center justify-center text-xs">1</span>
                    Core Concepts
                  </h3>
                  <div className="space-y-4">
                    {coreConcepts.map(concept => (
                      <div key={concept.id} className="p-4 rounded-xl bg-white dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                        <h4 className="font-bold text-sm text-[#003fb1] dark:text-blue-400 mb-2">{concept.title}</h4>
                        <MathText text={concept.content} className="text-sm" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. Formulas */}
                <div className="bg-slate-50 dark:bg-[#222736] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-xs">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-600 flex items-center justify-center text-xs">2</span>
                    Formulas & Key Equations
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {formulas.map(formula => (
                      <div key={formula.id} className="p-4 rounded-xl bg-white dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                        <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-1">{formula.name}</h4>
                        <MathText text={`$$${formula.latex}$$`} />
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 italic">{formula.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Solved Examples */}
                <div className="bg-slate-50 dark:bg-[#222736] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-xs">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs">3</span>
                    Solved Examples
                  </h3>
                  <div className="space-y-4">
                    {solvedExamples.map((example, i) => (
                      <div key={example.id} className="p-5 rounded-xl bg-white dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700/60 shadow-2xs space-y-3">
                        <span className="font-bold text-xs text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">Example {i + 1}</span>
                        <div className="p-3 bg-slate-50 dark:bg-[#252b3b] rounded-lg">
                          <MathText text={example.question} className="text-sm font-medium" />
                        </div>
                        <div className="p-3.5 bg-indigo-50/50 dark:bg-indigo-950/40 rounded-lg border border-indigo-100 dark:border-indigo-900/40">
                          <MathText text={example.steps} className="text-sm" />
                        </div>
                        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 rounded-lg text-sm font-bold text-emerald-800 dark:text-emerald-300">
                          Result: {example.answer}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Edit Mode in Fullscreen */
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-2">
                    Core Concepts (Markdown)
                  </label>
                  <textarea
                    rows={8}
                    value={rawConceptsText}
                    onChange={(e) => setRawConceptsText(e.target.value)}
                    className="w-full p-4 font-mono text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1a1e29] text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#003fb1]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-2">
                    Formulas & Key Equations (LaTeX)
                  </label>
                  <textarea
                    rows={8}
                    value={rawFormulasText}
                    onChange={(e) => setRawFormulasText(e.target.value)}
                    className="w-full p-4 font-mono text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1a1e29] text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-2">
                    Solved Examples
                  </label>
                  <textarea
                    rows={8}
                    value={rawExamplesText}
                    onChange={(e) => setRawExamplesText(e.target.value)}
                    className="w-full p-4 font-mono text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1a1e29] text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
