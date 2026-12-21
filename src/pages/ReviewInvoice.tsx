import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type ReactNode,
} from 'react'
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  Skeleton,
  DialogContent,
  DialogTitle,
  Divider,
  InputAdornment,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material'
import { Link as RouterLink, Navigate, useParams, useSearchParams } from 'react-router'
import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'
import { FiArrowLeft, FiDownload, FiEdit3, FiTrash2 } from 'react-icons/fi'
import { DEFAULT_BACKGROUND_COLOR } from '../mainStyleConst'
import legatoLogo from '../assets/legato-black.png'
import {
  CUSTOM_PACKAGE_ID,
  createRandomInvoiceNumber,
  getPackageTemplate,
} from '../context/invoiceBuilderConfig'
import { useInvoiceBuilder } from '../context/useInvoiceBuilder'
import {
  SECTION_IDS,
  ITEM_IDS,
} from '../components/Form/components/list-checker/testData'
import { formatCurrency, formatDisplayDate } from '../utils/invoiceFormatting'

const A4_WIDTH_PX = 794
const A4_HEIGHT_PX = Math.round((A4_WIDTH_PX * 297) / 210)
const PAGE_PADDING = '0.45in 0.4in 0.55in'
const PAGE_CONTENT_HEIGHT_PX = Math.round(A4_HEIGHT_PX - 0.45 * 96 - 0.55 * 96)
const PAGE_OVERFLOW_BUFFER_PX = 36
const packageSectionIds: string[] = [
  SECTION_IDS.AUDIO_SYSTEM,
  SECTION_IDS.LIGHTING_SYSTEM,
  SECTION_IDS.MICROPHONE,
  SECTION_IDS.DRUMS,
  SECTION_IDS.AMPLIFIERS,
  SECTION_IDS.OTHERS,
  SECTION_IDS.CREW_AND_TRANSPORT,
  SECTION_IDS.ADD_ONS,
]
const DEFAULT_PREPARED_BY = 'Philson S. Josol'
type DocumentType = 'Invoice' | 'Quotation' | 'Acknowledgement Receipt'
const documentTypes: DocumentType[] = [
  'Invoice',
  'Quotation',
  'Acknowledgement Receipt',
]
type AcknowledgementService =
  | 'Sounds and Lights'
  | 'Sound System'
  | 'LED Wall with Sounds and Lights'
  | 'Church Consultation'
const acknowledgementServices: AcknowledgementService[] = [
  'Sounds and Lights',
  'Sound System',
  'LED Wall with Sounds and Lights',
  'Church Consultation',
]
const isAcknowledgementService = (value: string | null): value is AcknowledgementService =>
  acknowledgementServices.includes(value as AcknowledgementService)
const signatureAssetModules = import.meta.glob(
  '../assets/philson-signature.png',
  {
    eager: true,
    import: 'default',
  },
) as Record<string, string>
const philsonSignature = Object.values(signatureAssetModules)[0]

const terms = [
  {
    title: 'Crew Meals',
    body: 'The client shall provide crew meals for all Legato Sounds & Lights personnel assigned to the event.',
  },
  {
    title: 'Down Payment & Balance',
    body: 'A 50% down payment is required to confirm the booking and reserve the event date. The remaining 50% balance is due on or before the event day.',
  },
  {
    title: 'Delivery, Setup, and Dismantling',
    body: 'Delivery and setup will be done at the agreed venue and schedule. Please ensure the venue is accessible for equipment load-in and load-out. Clients must coordinate access with the venue ahead of time.',
  },
  {
    title: 'Power Requirements',
    body: 'The client shall ensure that the venue provides stable electrical supply, dedicated circuits for sound and lights, and proper grounding to avoid equipment damage.',
  },
  {
    title: 'Equipment Safety',
    body: 'The client is responsible for maintaining a safe environment for the equipment and crew. Any loss or damage to equipment caused by negligence, guests, or external parties will be charged to the client.',
  },
  {
    title: 'Weather Conditions (for Outdoor Events)',
    body: 'For outdoor events, the client must provide tenting or roofing to protect sound and lighting equipment. In cases of heavy rain or unsafe conditions, Legato reserves the right to pause or halt operations to protect equipment.',
  },
  {
    title: 'Cancellation Policy',
    body: 'Down payments are non-refundable, but may be transferred to another available date if requested at least 14 days before the event. If the requested new date is already booked, the payment will remain as a credit for any future available date within the next 12 months.',
  },
]

const parseAmount = (value: string) => {
  const amount = Number(value)
  return Number.isNaN(amount) ? 0 : amount
}

const roundUpToNearestFiveHundred = (value: number) =>
  Math.ceil(value / 500) * 500

const sanitizeFilenamePart = (value: string, fallback: string) => {
  const sanitized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return sanitized || fallback
}

type SummaryRow = {
  title: string
  total: number
}

type DocumentMeta = {
  companyName: string
  companyAddress: string
  clientName: string
  eventVenue: string
  eventDate: string
  preparedDate: string
  invoiceNumber: string
}

type TableRow =
  | {
      id: string
      kind: 'package-section'
      no?: string
      description: string
      total?: string
      emphasize?: boolean
    }
  | {
      id: string
      kind: 'package-item'
      description: string
    }
  | {
      id: string
      kind: 'summary'
      no: string
      description: string
      total: string
    }
  | {
      id: string
      kind: 'grand-total'
      total: string
    }

type DocumentContentProps = {
  formValues: ReturnType<typeof useInvoiceBuilder>['formValues']
  meta: DocumentMeta
  packageSections: Array<
    ReturnType<typeof useInvoiceBuilder>['sections'][number] & {
      equipment: ReturnType<
        typeof useInvoiceBuilder
      >['sections'][number]['equipment']
    }
  >
  summaryRows: SummaryRow[]
  grandTotal: number
}

type EditCallbacks = {
  editMode: boolean
  onMetaChange: (field: keyof DocumentMeta, value: string) => void
  onRowChange: (id: string, field: 'description' | 'no' | 'total', value: string) => void
  onRowDelete: (id: string) => void
}

type DocumentBlock = {
  id: string
  node: ReactNode
  gapAfter?: number
  paginationBuffer?: number
  keepWithNext?: boolean
  pageBreakAfter?: boolean
}

const buildTableRows = ({
  formValues,
  packageSections,
  summaryRows,
  grandTotal,
}: Pick<
  DocumentContentProps,
  'formValues' | 'packageSections' | 'summaryRows' | 'grandTotal'
>): TableRow[] => {
  const packageRows =
    packageSections.length > 0
      ? packageSections.flatMap((section, sectionIndex) => [
          {
            id: `package-section-${section.id}`,
            kind: 'package-section' as const,
            no: sectionIndex === 0 ? '01' : undefined,
            description: section.label,
            total:
              section.isCustom
                ? `P${formatCurrency(section.customPrice ?? '')}`
                : sectionIndex === 0
                ? `P${formatCurrency(formValues.packageOnePrice)}`
                : undefined,
            emphasize: true,
          },
          ...section.equipment.map((item) => ({
            id: `package-item-${section.id}-${item.id}`,
            kind: 'package-item' as const,
            description: item.name,
          })),
        ])
      : [
          {
            id: 'package-empty',
            kind: 'package-item' as const,
            description:
              'Select package items from the builder page to populate this invoice.',
          },
        ]

  const addOnRows = summaryRows.map((row, index) => ({
    id: `summary-${index + 2}`,
    kind: 'summary' as const,
    no: String(index + 2).padStart(2, '0'),
    description: row.title,
    total: `P${formatCurrency(String(row.total))}`,
  }))

  return [
    ...packageRows,
    ...addOnRows,
    {
      id: 'grand-total',
      kind: 'grand-total',
      total: `TOTAL: P${formatCurrency(String(grandTotal))}`,
    },
  ]
}

const EditableText = ({
  value,
  onChange,
  editMode,
  component = 'span',
  sx,
}: {
  value: string
  onChange: (value: string) => void
  editMode: boolean
  component?: 'span' | 'div'
  sx?: object
}) => (
  <Box
    component={component}
    contentEditable={editMode}
    suppressContentEditableWarning
    onBlur={(event: FocusEvent<HTMLElement>) =>
      onChange(event.currentTarget.innerText)
    }
    sx={{
      whiteSpace: 'pre-wrap',
      minWidth: editMode ? '0.75rem' : undefined,
      borderRadius: '2px',
      transition: 'outline-color 120ms ease, background-color 120ms ease',
      ...(editMode
        ? {
            cursor: 'text',
            outline: '1px dashed transparent',
            '&:hover': { outlineColor: '#8bb6ee' },
            '&:focus': {
              outline: '2px solid #4a90e2',
              backgroundColor: 'rgba(74, 144, 226, 0.07)',
            },
          }
        : {}),
      ...sx,
    }}
  >
    {value || ' '}
  </Box>
)

const DocumentHeaderBlock = ({
  meta,
  documentType,
  edit,
}: Pick<DocumentContentProps, 'meta'> & {
  documentType: DocumentType
  edit: EditCallbacks
}) => {
  const isAcknowledgementReceipt = documentType === 'Acknowledgement Receipt'

  return (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: isAcknowledgementReceipt ? 5 : 3 }}>
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 2,
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
        <EditableText
          value={meta.companyName}
          onChange={(value) => edit.onMetaChange('companyName', value)}
          editMode={edit.editMode}
          component='div'
          sx={{
            fontSize: 13,
            fontWeight: 700,
            color: '#2b2e3a',
          }}
        />
        <EditableText
          value={meta.companyAddress}
          onChange={(value) => edit.onMetaChange('companyAddress', value)}
          editMode={edit.editMode}
          component='div'
          sx={{
            fontSize: 10,
            fontWeight: 500,
            color: '#4b4f5c',
            maxWidth: '24rem',
          }}
        />
      </Box>
      <Box
        sx={{
          width: '13rem',
          height: 'auto',
          borderRadius: '50px',
        }}
      >
        <img
          style={{ width: '100%', objectFit: 'cover' }}
          src={legatoLogo}
          alt='Legato Sounds and Lights'
        />
      </Box>
    </Box>

    <Box>
      <Typography
        sx={{
          fontSize: { xs: 34, md: 44 },
          lineHeight: 1,
          fontWeight: 700,
          color: '#464854',
        }}
      >
        {documentType}
      </Typography>
      {!isAcknowledgementReceipt ? (
        <Typography
          sx={{
            fontSize: 15,
            marginTop: '0.35rem',
            letterSpacing: '0.06em',
            color: '#b3afb1',
            fontWeight: 700,
          }}
        >
          {documentType.toUpperCase()} #{' '}
          <EditableText
            value={meta.invoiceNumber}
            onChange={(value) => edit.onMetaChange('invoiceNumber', value)}
            editMode={edit.editMode}
          />
        </Typography>
      ) : null}
    </Box>

    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 3,
      }}
    >
      <Box sx={{ flex: '1 1 18rem' }}>
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#47506a' }}>
          PREPARED FOR{' '}
          <EditableText
            value={meta.clientName}
            onChange={(value) => edit.onMetaChange('clientName', value)}
            editMode={edit.editMode}
          />
        </Typography>
        {!isAcknowledgementReceipt ? (
          <Typography sx={{ fontSize: 14, marginTop: '2rem' }}>
            Event Venue:{' '}
            <Box component='span' sx={{ fontWeight: 500 }}>
              <EditableText
                value={meta.eventVenue}
                onChange={(value) => edit.onMetaChange('eventVenue', value)}
                editMode={edit.editMode}
              />
            </Box>
          </Typography>
        ) : null}
      </Box>
      <Box sx={{ minWidth: '12rem' }}>
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#47506a' }}>
          {isAcknowledgementReceipt ? 'DATE' : 'PREPARED DATE'}
        </Typography>
        <Typography sx={{ fontSize: 14, marginBottom: '0.8rem' }}>
          <EditableText
            value={meta.preparedDate}
            onChange={(value) => edit.onMetaChange('preparedDate', value)}
            editMode={edit.editMode}
          />
        </Typography>
        {!isAcknowledgementReceipt ? (
          <>
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#47506a' }}>
              EVENT DATE
            </Typography>
            <Typography sx={{ fontSize: 14 }}>
              <EditableText
                value={meta.eventDate}
                onChange={(value) => edit.onMetaChange('eventDate', value)}
                editMode={edit.editMode}
              />
            </Typography>
          </>
        ) : null}
      </Box>
    </Box>

    <Divider />
  </Box>
  )
}

const TableHeader = () => (
  <Box
    sx={{
      display: 'grid',
      gridTemplateColumns: '44px minmax(0, 1fr) 126px',
      background: '#040404',
      color: '#ffffff',
      fontSize: 13,
      fontWeight: 700,
      borderLeft: '1px solid #dfe3eb',
      borderRight: '1px solid #dfe3eb',
    }}
  >
    <Box sx={{ padding: '0.75rem 0.5rem', borderRight: '1px solid #dfe3eb' }}>
      No.
    </Box>
    <Box sx={{ padding: '0.75rem 0.6rem', borderRight: '1px solid #dfe3eb' }}>
      Package Inclusions
    </Box>
    <Box sx={{ padding: '0.75rem 0.6rem', textAlign: 'right' }}>TOTAL</Box>
  </Box>
)

const TableRowView = ({ row, edit }: { row: TableRow; edit?: EditCallbacks }) => {
    if (row.kind === 'grand-total') {
      return (
        <Box
          sx={{
            borderTop: '2px solid #dfe3eb',
            borderLeft: '1px solid #dfe3eb',
            borderRight: '1px solid #dfe3eb',
            display: 'flex',
            justifyContent: 'flex-end',
            padding: '1rem 0.9rem',
          }}
        >
        <EditableText
          value={row.total}
          onChange={(value) => edit?.onRowChange(row.id, 'total', value)}
          editMode={Boolean(edit?.editMode)}
          sx={{ fontSize: 16, fontWeight: 700, color: '#394158' }}
        />
      </Box>
    )
  }

  return (
      <Box
        sx={{
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: '44px minmax(0, 1fr) 126px',
          minHeight: row.kind === 'package-item' ? '1.95rem' : '3rem',
          borderTop: row.kind === 'summary' ? '1px solid #dfe3eb' : 'none',
          borderLeft: '1px solid #dfe3eb',
          borderRight: '1px solid #dfe3eb',
        }}
      >
      <Box
        sx={{
          borderRight: '1px solid #dfe3eb',
          padding: '0.65rem 0.5rem',
          fontSize: 14,
          color: row.kind === 'package-item' ? 'transparent' : '#2b2e3a',
        }}
      >
        {'no' in row ? (
          <EditableText
            value={row.no ?? ''}
            onChange={(value) => edit?.onRowChange(row.id, 'no', value)}
            editMode={Boolean(edit?.editMode)}
          />
        ) : ' '}
      </Box>
      <Box
        sx={{
          borderRight: '1px solid #dfe3eb',
          padding:
            row.kind === 'package-item' ? '0.28rem 0.7rem' : '0.65rem 0.7rem',
          fontSize: row.kind === 'package-item' ? 13.5 : 14,
          fontWeight:
            row.kind === 'package-item'
              ? 500
              : row.kind === 'package-section' && row.emphasize
                ? 700
                : 600,
          color: row.kind === 'package-item' ? '#4f5868' : '#2f3746',
          lineHeight: row.kind === 'package-item' ? 1.2 : 1.35,
        }}
      >
        {row.kind === 'package-item' ? '• ' : null}
        <EditableText
          value={row.description}
          onChange={(value) => edit?.onRowChange(row.id, 'description', value)}
          editMode={Boolean(edit?.editMode)}
        />
      </Box>
      <Box
        sx={{
          padding: '0.65rem 0.7rem',
          fontSize: 14,
          textAlign: 'right',
          fontWeight: row.kind === 'summary' ? 600 : 500,
          color: '#2f3746',
        }}
      >
        {'total' in row ? (
          <EditableText
            value={row.total ?? ''}
            onChange={(value) => edit?.onRowChange(row.id, 'total', value)}
            editMode={Boolean(edit?.editMode)}
          />
        ) : ' '}
      </Box>
      {edit?.editMode ? (
        <Box
          component='button'
          type='button'
          className='invoice-edit-control'
          aria-label='Remove row'
          onClick={() => edit.onRowDelete(row.id)}
          sx={{
            position: 'absolute',
            right: -26,
            alignSelf: 'center',
            border: 0,
            background: 'transparent',
            color: '#c23b4a',
            cursor: 'pointer',
            padding: '4px',
            display: 'inline-flex',
          }}
        >
          <FiTrash2 size={14} />
        </Box>
      ) : null}
    </Box>
  )
}

const SummaryTableBlock = ({ rows, edit }: { rows: TableRow[]; edit?: EditCallbacks }) => (
  <Box>
    <TableHeader />
    {rows.map((row) => (
      <TableRowView key={row.id} row={row} edit={edit} />
    ))}
  </Box>
)

const TermsHeadingBlock = () => (
  <Box sx={{ paddingTop: '0.5rem' }}>
    <Typography sx={{ fontSize: 15, fontWeight: 800 }}>
      TERMS AND CONDITIONS:
    </Typography>
  </Box>
)

// Only the visible preview receives the editor. Measurement and PDF pages
// render the same duration as plain document text.
const EventDurationEditorContext = createContext<{
  value: string
  invalid: boolean
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
} | null>(null)

const EventDurationText = ({ hours }: { hours: number }) => {
  const editor = useContext(EventDurationEditorContext)
  const [editing, setEditing] = useState(false)

  return (
    <>
      Our standard service covers up to{' '}
      {!editor ? hours : editing || editor.invalid ? (
        <Box
          component='input'
          type='number'
          name='eventDurationHours'
          inputMode='decimal'
          min={0}
          step='any'
          aria-label='Event duration (hours)'
          aria-invalid={editor.invalid}
          autoFocus
          value={editor.value}
          onChange={editor.onChange}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={() => {
            if (!editor.invalid) setEditing(false)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.currentTarget.blur()
            }
          }}
          sx={{
            appearance: 'textfield',
            '&::-webkit-inner-spin-button, &::-webkit-outer-spin-button': {
              appearance: 'none',
              margin: 0,
            },
            width: `${Math.max(2, Math.min(8, editor.value.length + 1))}ch`,
            font: 'inherit',
            color: 'inherit',
            lineHeight: 'inherit',
            textAlign: 'center',
            padding: '0 2px',
            boxSizing: 'content-box',
            border: '1px solid',
            borderColor: editor.invalid ? '#d92d20' : '#4a90e2',
            borderRadius: '3px',
            background: '#fff',
            outline: 'none',
          }}
        />
      ) : (
        <Box
          component='button'
          type='button'
          aria-label={`Edit event duration, ${hours} ${hours === 1 ? 'hour' : 'hours'}`}
          onClick={() => setEditing(true)}
          sx={{
            font: 'inherit',
            lineHeight: 'inherit',
            color: 'inherit',
            cursor: 'text',
            background: 'rgba(74, 144, 226, 0.07)',
            border: 0,
            borderBottom: '1px dashed #4a90e2',
            borderRadius: '2px',
            padding: '0 3px',
            '&:focus-visible': { outline: '2px solid #4a90e2' },
          }}
        >
          {hours}
        </Box>
      )}{' '}
      {hours === 1 ? 'hour' : 'hours'} of event time, including programme proper and live performances. Additional hours will be charged at P2,000 per hour.
      {editor?.invalid && (
        <Box component='span' role='alert' sx={{ display: 'block', color: '#b42318', fontSize: 12 }}>
          Enter a duration greater than zero.
        </Box>
      )}
    </>
  )
}

const TermBlock = ({
  index,
  title,
  children,
}: {
  index: number
  title: string
  children: ReactNode
}) => (
  <Box>
    <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>
      {index + 1}. {title}
    </Typography>
    <Typography sx={{ fontSize: 13.5, lineHeight: 1.45 }}>
      {children}
    </Typography>
  </Box>
)

const SignatureBlock = () => (
  <Box
    sx={{
      paddingTop: '1.5rem',
      display: 'flex',
      justifyContent: 'flex-end',
    }}
  >
    <Box sx={{ width: '18rem', textAlign: 'center' }}>
      <Box
        sx={{
          height: '4.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderBottom: '1px solid #6c7487',
        }}
      >
        {philsonSignature ? (
          <img
            src={philsonSignature}
            alt='Philson signature'
            style={{
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
            }}
          />
        ) : (
          <Box
            sx={{
              color: '#8a92a2',
              fontSize: 14,
              letterSpacing: '0.06em',
            }}
          >
            SIGNATURE HERE
          </Box>
        )}
      </Box>
      <Typography sx={{ fontSize: 15, fontWeight: 700, marginTop: '0.55rem' }}>
        {DEFAULT_PREPARED_BY}
      </Typography>
      <Typography sx={{ fontSize: 13, color: '#707786' }}>
        Proprietor, Legato Sounds and Lights
      </Typography>
    </Box>
  </Box>
)

const PageContent = ({ blocks }: { blocks: DocumentBlock[] }) => (
  <Box sx={{ display: 'flex', flexDirection: 'column' }}>
    {blocks.map((block, index) => (
      <Box
        key={block.id}
        sx={{
          marginBottom:
            index === blocks.length - 1 ? 0 : (block.gapAfter ?? 24),
        }}
      >
        {block.node}
      </Box>
    ))}
  </Box>
)

const TermsSectionBlocks = ({ blocks }: { blocks: DocumentBlock[] }) => (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
    {blocks.map((block) => (
      <Box key={block.id}>{block.node}</Box>
    ))}
  </Box>
)

const buildTableBlocks = (rows: TableRow[][], edit: EditCallbacks): DocumentBlock[] =>
  rows.map((pageRows, index) => ({
    id: `summary-table-${index + 1}`,
    node: <SummaryTableBlock rows={pageRows} edit={edit} />,
    gapAfter: 0,
    pageBreakAfter: true,
  }))

const buildDocumentBlocks = ({
  meta,
  documentType,
  tableBlocks,
  edit,
  eventDurationHours,
}: Pick<DocumentContentProps, 'meta'> & {
  documentType: DocumentType
  tableBlocks: DocumentBlock[]
  edit: EditCallbacks
  eventDurationHours: number
}): DocumentBlock[] => {
  const documentTableBlocks = documentType === 'Acknowledgement Receipt'
    ? tableBlocks.map((block, index) => (
        index === tableBlocks.length - 1
          ? { ...block, pageBreakAfter: false, gapAfter: 24 }
          : block
      ))
    : tableBlocks
  const termsBlocks: DocumentBlock[] = [
    {
      id: 'terms-heading',
      node: <TermsHeadingBlock />,
      paginationBuffer: 12,
      keepWithNext: true,
    },
    {
      id: 'term-1',
      node: (
        <TermBlock index={0} title='Event Duration'>
          <EventDurationText hours={eventDurationHours} />
        </TermBlock>
      ),
      paginationBuffer: 28,
    },
    ...terms.map((term, index) => ({
      id: `term-${index + 2}`,
      node: <TermBlock index={index + 1} title={term.title}>{term.body}</TermBlock>,
      paginationBuffer: 28,
    })),
  ]

  return [
    {
      id: 'header',
      node: (
        <DocumentHeaderBlock
          meta={meta}
          documentType={documentType}
          edit={edit}
        />
      ),
      gapAfter: 0,
    },
    ...documentTableBlocks,
    ...(documentType === 'Acknowledgement Receipt'
      ? []
      : [{
          id: 'terms-section',
          node: <TermsSectionBlocks blocks={termsBlocks} />,
          gapAfter: 24,
          paginationBuffer: 24,
        }]),
    {
      id: 'signature',
      node: <SignatureBlock />,
      gapAfter: 0,
      paginationBuffer: 20,
    },
  ]
}

const ReviewInvoice = () => {
  const { packageId } = useParams()
  const [searchParams] = useSearchParams()
  const template = packageId ? getPackageTemplate(packageId) : undefined
  const isCustomPackage = packageId === CUSTOM_PACKAGE_ID
  const { activePackageId, formValues, sections, selectPackageTemplate, handleFieldChange } =
    useInvoiceBuilder()
  const exportPageRefs = useRef<Array<HTMLDivElement | null>>([])
  const measureBlockRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const measureTableRowRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const [isExporting, setIsExporting] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [exportFilename, setExportFilename] = useState('')
  const [editMode, setEditMode] = useState(true)
  const [documentType, setDocumentType] = useState<DocumentType>(() => (
    searchParams.get('documentType') === 'acknowledgement-receipt'
      ? 'Acknowledgement Receipt'
      : 'Invoice'
  ))
  const eventDurationHours = Number(formValues.eventDurationHours)
  const invalidEventDuration =
    documentType !== 'Acknowledgement Receipt' &&
    (!Number.isFinite(eventDurationHours) || eventDurationHours <= 0)
  const acknowledgementService = (() => {
    const service = searchParams.get('service')
    return isAcknowledgementService(service) ? service : 'Sounds and Lights'
  })()
  const [measuredBlockHeights, setMeasuredBlockHeights] = useState<
    Record<string, number>
  >({})
  const [measuredTableRowHeights, setMeasuredTableRowHeights] = useState<
    Record<string, number>
  >({})
  const initialInvoiceNumber = useMemo(() => createRandomInvoiceNumber(), [])
  const initialPreparedDate = useMemo(
    () => new Date().toISOString().slice(0, 10),
    [],
  )
  const [meta, setMeta] = useState<DocumentMeta>(() => ({
    companyName: 'Legato Sounds and Lights',
    companyAddress:
      'Block 27 lot 9, St. Joseph Homes, Brgy. Inocencio Trece Martires City, Cavite',
    clientName: formValues.clientName,
    eventVenue: formValues.eventVenue,
    eventDate: formatDisplayDate(formValues.eventDate),
    preparedDate: formatDisplayDate(initialPreparedDate),
    invoiceNumber: initialInvoiceNumber,
  }))

  useEffect(() => {
    if (!packageId || !template || activePackageId === packageId) {
      return
    }

    selectPackageTemplate(packageId)
  }, [activePackageId, packageId, selectPackageTemplate, template])

  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: 'auto',
    })
  }, [packageId])

  const isInvalidRoute = !packageId || (!template && !isCustomPackage)

  const packageSections = useMemo(
    () => sections
      .filter((section) => section.isCustom || packageSectionIds.includes(section.id))
      .map((section) => ({
        ...section,
        equipment: section.equipment.filter((item) => item.isChecked),
      }))
      .filter((section) => section.equipment.length > 0),
    [sections],
  )

  const ledWallSelection = sections
    .find((section) => section.id === SECTION_IDS.LED_WALL)
    ?.equipment.find((item) => item.isChecked)

  const hasOrFee = Boolean(
    sections.find(
      (section) => section.id === SECTION_IDS.OFFICIAL_RECEIPT_FEE,
    )?.equipment[0]?.isChecked,
  )
  const hasTranspoFee = Boolean(
    sections.find(
      (section) => section.id === SECTION_IDS.TRANSPORTATION_FEE,
    )?.equipment[0]?.isChecked,
  )
  const hasRiser = Boolean(
    sections.find(
      (section) => section.id === SECTION_IDS.LED_WALL_RISER,
    )?.equipment[0]?.isChecked,
  )

  const packageTotal = parseAmount(formValues.packageOnePrice)
  const ledWallTotal = ledWallSelection
    ? ledWallSelection.id === ITEM_IDS.LED_WALL_9X14
      ? 18000
      : ledWallSelection.id === ITEM_IDS.LED_WALL_9X12
        ? 15000
        : 0
    : 0
  const riserTotal =
    hasRiser && ledWallSelection?.id === ITEM_IDS.LED_WALL_9X14
      ? 2000
      : hasRiser && ledWallTotal > 0
        ? 3000
        : 0
  const transpoTotal = hasTranspoFee
    ? parseAmount(formValues.transpoFeePrice)
    : 0
  const customSectionsTotal = packageSections.reduce(
    (total, section) =>
      total + (section.isCustom ? parseAmount(section.customPrice ?? '') : 0),
    0,
  )
  const subtotalBeforeOr =
    packageTotal + ledWallTotal + riserTotal + transpoTotal + customSectionsTotal
  const orFeeTotal = hasOrFee
    ? roundUpToNearestFiveHundred(subtotalBeforeOr * 0.12)
    : 0

  const summaryRows = useMemo<SummaryRow[]>(() => [
    ledWallSelection
      ? {
          title: ledWallSelection.name,
          total: ledWallTotal,
        }
      : null,
    riserTotal > 0
      ? {
          title: 'LED Wall Riser',
          total: riserTotal,
        }
      : null,
    hasOrFee
      ? {
          title: 'OR Fee',
          total: orFeeTotal,
        }
      : null,
    hasTranspoFee
      ? {
          title: 'Transpo fee',
          total: transpoTotal,
        }
      : null,
  ].filter(Boolean) as SummaryRow[], [
    hasOrFee,
    hasTranspoFee,
    ledWallSelection,
    ledWallTotal,
    orFeeTotal,
    riserTotal,
    transpoTotal,
  ])

  const grandTotal = subtotalBeforeOr + orFeeTotal

  const generatedTableRows = useMemo<TableRow[]>(() => {
    if (documentType === 'Acknowledgement Receipt') {
      const total = `P${formatCurrency(String(grandTotal))}`

      return [
        {
          id: 'acknowledgement-service',
          kind: 'summary',
          no: '01',
          description: acknowledgementService,
          total,
        },
        {
          id: 'grand-total',
          kind: 'grand-total',
          total: `TOTAL: ${total}`,
        },
      ]
    }

    return buildTableRows({
      formValues,
      packageSections,
      summaryRows,
      grandTotal,
    })
  }, [acknowledgementService, documentType, formValues, grandTotal, packageSections, summaryRows])
  // Preview and PDF export must read the same editable rows, including receipts.
  const [documentTableRows, setTableRows] = useState<TableRow[]>(generatedTableRows)
  const documentDirtyRef = useRef(false)

  useEffect(() => {
    if (documentDirtyRef.current) return
    setTableRows(generatedTableRows)
    setMeta((current) => ({
      ...current,
      clientName: formValues.clientName,
      eventVenue: formValues.eventVenue,
      eventDate: formatDisplayDate(formValues.eventDate),
    }))
  }, [formValues.clientName, formValues.eventDate, formValues.eventVenue, generatedTableRows])

  const editCallbacks = useMemo<EditCallbacks>(() => ({
    editMode,
    onMetaChange: (field, value) => {
      documentDirtyRef.current = true
      setMeta((current) => ({ ...current, [field]: value }))
    },
    onRowChange: (id, field, value) => {
      documentDirtyRef.current = true
      setTableRows((current) => current.map((row) => (
        row.id === id ? ({ ...row, [field]: value } as TableRow) : row
      )))
    },
    onRowDelete: (id) => {
      documentDirtyRef.current = true
      setTableRows((current) => current.filter((row) => row.id !== id))
    },
  }), [editMode])

  useLayoutEffect(() => {
    const nextHeights = Object.fromEntries(
      documentTableRows.map((row) => [
        row.id,
        Math.ceil(
          measureTableRowRefs.current[row.id]?.getBoundingClientRect().height ??
            0,
        ),
      ]),
    )

    setMeasuredTableRowHeights((current) => {
      const currentKeys = Object.keys(current)
      const nextKeys = Object.keys(nextHeights)

      if (
        currentKeys.length === nextKeys.length &&
        nextKeys.every((key) => current[key] === nextHeights[key])
      ) {
        return current
      }

      return nextHeights
    })
  }, [documentTableRows])

  const paginatedTableRows = useMemo(() => {
    const tableHeaderHeight = 44

    if (documentTableRows.some((row) => !measuredTableRowHeights[row.id])) {
      return [documentTableRows]
    }

    const headerHeight = measuredBlockHeights.header ?? 0
    const firstPageAvailableHeight = Math.max(
      PAGE_CONTENT_HEIGHT_PX - headerHeight - PAGE_OVERFLOW_BUFFER_PX,
      tableHeaderHeight,
    )

    const pages: TableRow[][] = []
    let currentPage: TableRow[] = []
    let currentHeight = tableHeaderHeight
    let currentPageLimit = firstPageAvailableHeight

    documentTableRows.forEach((row) => {
      const rowHeight = measuredTableRowHeights[row.id]

      if (
        currentPage.length > 0 &&
        currentHeight + rowHeight > currentPageLimit
      ) {
        pages.push(currentPage)
        currentPage = [row]
        currentHeight = tableHeaderHeight + rowHeight
        currentPageLimit = PAGE_CONTENT_HEIGHT_PX - PAGE_OVERFLOW_BUFFER_PX
        return
      }

      currentPage.push(row)
      currentHeight += rowHeight
    })

    if (currentPage.length > 0) {
      pages.push(currentPage)
    }

    return pages
  }, [documentTableRows, measuredBlockHeights.header, measuredTableRowHeights])

  const tableBlocks = useMemo(
    () => buildTableBlocks(paginatedTableRows, editCallbacks),
    [editCallbacks, paginatedTableRows],
  )

  const documentBlocks = useMemo(
    () =>
      buildDocumentBlocks({
        meta,
        documentType,
        tableBlocks,
        edit: editCallbacks,
        eventDurationHours: invalidEventDuration ? 6 : eventDurationHours,
      }),
    [documentType, editCallbacks, eventDurationHours, invalidEventDuration, meta, tableBlocks],
  )

  useLayoutEffect(() => {
    const nextHeights = Object.fromEntries(
      documentBlocks.map((block) => [
        block.id,
        Math.ceil(
          measureBlockRefs.current[block.id]?.getBoundingClientRect().height ??
            0,
        ),
      ]),
    )

    setMeasuredBlockHeights((current) => {
      const currentKeys = Object.keys(current)
      const nextKeys = Object.keys(nextHeights)

      if (
        currentKeys.length === nextKeys.length &&
        nextKeys.every((key) => current[key] === nextHeights[key])
      ) {
        return current
      }

      return nextHeights
    })
  }, [documentBlocks])

  const paginatedBlocks = useMemo(() => {
    if (documentBlocks.some((block) => !measuredBlockHeights[block.id])) {
      return [documentBlocks]
    }

    const pages: DocumentBlock[][] = []
    let currentPage: DocumentBlock[] = []
    let currentHeight = 0

    documentBlocks.forEach((block, index) => {
      const blockHeight =
        measuredBlockHeights[block.id] + (block.paginationBuffer ?? 0)
      const gapHeight =
        currentPage.length > 0
          ? (currentPage[currentPage.length - 1].gapAfter ?? 24)
          : 0
      const nextBlock = documentBlocks[index + 1]
      const keepWithNextHeight =
        block.keepWithNext && nextBlock
          ? (block.gapAfter ?? 24) +
            measuredBlockHeights[nextBlock.id] +
            (nextBlock.paginationBuffer ?? 0)
          : 0

      if (
        currentPage.length > 0 &&
        currentHeight + gapHeight + blockHeight + keepWithNextHeight >
          PAGE_CONTENT_HEIGHT_PX - PAGE_OVERFLOW_BUFFER_PX
      ) {
        pages.push(currentPage)
        currentPage = [block]
        currentHeight = blockHeight
        return
      }

      currentPage.push(block)
      currentHeight += gapHeight + blockHeight

      if (block.pageBreakAfter) {
        pages.push(currentPage)
        currentPage = []
        currentHeight = 0
      }
    })

    if (currentPage.length > 0) {
      pages.push(currentPage)
    }

    return pages
  }, [documentBlocks, measuredBlockHeights])

  useEffect(() => {
    exportPageRefs.current = exportPageRefs.current.slice(
      0,
      paginatedBlocks.length,
    )
  }, [paginatedBlocks.length])

  if (isInvalidRoute) {
    return <Navigate to='/' replace />
  }

  const buildDefaultFilename = () => {
    const preparedForPart = sanitizeFilenamePart(meta.clientName, 'client')
    const exportDatePart = sanitizeFilenamePart(meta.preparedDate, 'date')
    const documentTypePart = sanitizeFilenamePart(documentType, 'document')
    return `legato-sounds-and-lights-${documentTypePart}-${preparedForPart}-${meta.invoiceNumber || 'draft'}-${exportDatePart}`
  }

  const handleExportClick = () => {
    if (isExporting || invalidEventDuration) return
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    setExportFilename(buildDefaultFilename())
    setExportModalOpen(true)
  }

  const handleExportPdf = async (filename: string) => {
    if (exportPageRefs.current.length === 0 || isExporting || invalidEventDuration) return

    try {
      setIsExporting(true)
      await document.fonts.ready

      const pdf = new jsPDF('p', 'mm', 'a4')
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()

      for (const [pageIndex, pageRef] of exportPageRefs.current.entries()) {
        if (!pageRef) {
          throw new Error('Unable to find one or more export pages')
        }

        const canvas = await html2canvas(pageRef, {
          scale: 1.5,
          useCORS: true,
          backgroundColor: '#ffffff',
          width: pageRef.scrollWidth,
          height: pageRef.scrollHeight,
          windowWidth: pageRef.scrollWidth,
          windowHeight: pageRef.scrollHeight,
        })

        if (pageIndex > 0) {
          pdf.addPage()
        }

        pdf.addImage(
          canvas.toDataURL('image/jpeg', 0.86),
          'JPEG',
          0,
          0,
          pageWidth,
          pageHeight,
        )
      }

      pdf.save(`${filename.trim() || buildDefaultFilename()}.pdf`)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Box
      sx={{
        background: `var(--legato-page, ${DEFAULT_BACKGROUND_COLOR})`,
        color: '#111827',
        minHeight: '100vh',
        padding: { xs: '1rem', md: '2rem' },
        '@media print': {
          background: '#ffffff',
          padding: 0,
        },
      }}
    >
      <Box
        sx={{
          position: 'sticky',
          top: 'calc(var(--legato-mobile-header-height, 0px) + 16px)',
          zIndex: 20,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.25,
          width: '100%',
          boxSizing: 'border-box',
          maxWidth: 1120,
          margin: '0 auto 1rem',
          padding: '0.625rem',
          border: '1px solid rgba(208, 213, 221, 0.9)',
          borderRadius: '12px',
          background: 'rgba(255, 255, 255, 0.94)',
          boxShadow: '0 10px 30px rgba(16, 24, 40, 0.09)',
          backdropFilter: 'blur(14px)',
          '@media print': {
            display: 'none',
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            minWidth: 0,
            flex: { xs: '1 1 100%', md: '0 1 auto' },
          }}
        >
          <Button
            component={RouterLink}
            to='/'
            variant='text'
            startIcon={<FiArrowLeft />}
            sx={{
              flexShrink: 0,
              minHeight: 40,
              color: '#344054',
              fontWeight: 700,
              textTransform: 'none',
              borderRadius: '8px',
            }}
          >
            Business tracker
          </Button>
          {searchParams.get('documentType') === 'acknowledgement-receipt' ? (
            <Box
              sx={{
                minWidth: 0,
                padding: '0.55rem 0.8rem',
                borderLeft: '1px solid #e4e7ec',
                color: '#475467',
                fontSize: 13,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Acknowledgement Receipt
            </Box>
          ) : (
            <TextField
              select
              size='small'
              label='Document type'
              value={documentType}
              onChange={(event) => setDocumentType(event.target.value as DocumentType)}
              sx={{
                width: { xs: '100%', sm: 190 },
                '& .MuiOutlinedInput-root': { borderRadius: '8px' },
              }}
            >
              {documentTypes
                .filter((type) => type !== 'Acknowledgement Receipt')
                .map((type) => (
                  <MenuItem key={type} value={type}>{type}</MenuItem>
                ))}
            </TextField>
          )}
        </Box>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: { xs: 'stretch', sm: 'flex-end' },
            flexWrap: { xs: 'wrap', sm: 'nowrap' },
            gap: 0.75,
            flex: { xs: '1 1 100%', md: '0 1 auto' },
            '& > .MuiButton-root': {
              minHeight: 40,
              borderRadius: '8px',
              textTransform: 'none',
              whiteSpace: 'nowrap',
            },
          }}
        >
          <Button
            component={RouterLink}
            to={`/package/${packageId}${
              searchParams.toString() ? `?${searchParams.toString()}` : ''
            }`}
            variant='text'
            startIcon={<FiArrowLeft />}
            aria-label='Back to edit'
            sx={{ color: '#475467' }}
          >
            Back to form
          </Button>
          <Button
            variant='outlined'
            disabled={invalidEventDuration}
            onClick={() => setEditMode((current) => !current)}
            startIcon={<FiEdit3 />}
            sx={{ borderColor: '#d0d5dd', color: '#344054' }}
          >
            {editMode ? 'Done' : 'Edit'}
          </Button>
          <Button
            variant='contained'
            startIcon={<FiDownload />}
            onClick={handleExportClick}
            disabled={isExporting || invalidEventDuration}
            aria-label={isExporting ? 'Exporting PDF' : 'Export as PDF'}
            sx={{ px: 2, boxShadow: 'none' }}
          >
            {isExporting ? <Skeleton animation='wave' width={84} height={23} /> : 'Export PDF'}
          </Button>
        </Box>
      </Box>

      {editMode ? (
        <Typography
          sx={{
            maxWidth: `${A4_WIDTH_PX}px`,
            mx: 'auto',
            mb: 1.5,
            color: 'var(--legato-muted, #667085)',
            fontSize: 13,
            textAlign: 'center',
          }}
        >
          Click text inside the document to edit it. Changes repaginate after you click outside the edited text.
        </Typography>
      ) : null}

      <Box
        sx={{
          width: '100%',
          overflowX: 'auto',
          overflowY: 'hidden',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-x pan-y pinch-zoom',
          paddingBottom: '0.5rem',
        }}
      >
        <Box
          sx={{
            width: `${A4_WIDTH_PX}px`,
            margin: '0 auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            fontFamily: 'Montserrat, sans-serif',
          }}
        >
          {paginatedBlocks.map((pageBlocks, index) => (
            <Box
              key={`preview-page-${index + 1}`}
              data-testid="preview-page"
              sx={{
                border: '1px solid #d9d9df',
                width: `${A4_WIDTH_PX}px`,
                height: `${A4_HEIGHT_PX}px`,
                margin: '0 auto',
                padding: PAGE_PADDING,
                background: '#ffffff',
                boxSizing: 'border-box',
                overflow: 'hidden',
                '@media print': {
                  border: 'none',
                },
              }}
            >
              <EventDurationEditorContext.Provider value={editMode ? {
                value: formValues.eventDurationHours,
                invalid: invalidEventDuration,
                onChange: handleFieldChange,
              } : null}>
                <PageContent blocks={pageBlocks} />
              </EventDurationEditorContext.Provider>
            </Box>
          ))}
        </Box>
      </Box>

      <Box
        sx={{
          position: 'fixed',
          left: '-200vw',
          top: 0,
          opacity: 0,
          pointerEvents: 'none',
          zIndex: -2,
        }}
      >
        <Box
          sx={{
            width: `${A4_WIDTH_PX}px`,
            padding: PAGE_PADDING,
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
            fontFamily: 'Montserrat, sans-serif',
          }}
        >
          <Box sx={{ border: '1px solid #dfe3eb' }}>
            <TableHeader />
            {documentTableRows.map((row) => (
              <Box
                key={`measure-row-${row.id}`}
                ref={(node: HTMLDivElement | null) => {
                  measureTableRowRefs.current[row.id] = node
                }}
              >
                <TableRowView row={row} />
              </Box>
            ))}
          </Box>
        </Box>
        <Box
          sx={{
            width: `${A4_WIDTH_PX}px`,
            padding: PAGE_PADDING,
            boxSizing: 'border-box',
            fontFamily: 'Montserrat, sans-serif',
          }}
        >
          {documentBlocks.map((block, index) => (
            <Box
              key={`measure-${block.id}`}
              ref={(node: HTMLDivElement | null) => {
                measureBlockRefs.current[block.id] = node
              }}
              sx={{
                marginBottom:
                  index === documentBlocks.length - 1
                    ? 0
                    : (block.gapAfter ?? 24),
              }}
            >
              {block.node}
            </Box>
          ))}
        </Box>
      </Box>

      <Box
        sx={{
          position: 'fixed',
          left: '-200vw',
          top: 0,
          width: `${A4_WIDTH_PX}px`,
          opacity: 0,
          pointerEvents: 'none',
          zIndex: -1,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {paginatedBlocks.map((pageBlocks, index) => (
          <Box
            key={`export-page-${index + 1}`}
            data-testid="export-page"
            ref={(node: HTMLDivElement | null) => {
              exportPageRefs.current[index] = node
            }}
            sx={{
              width: `${A4_WIDTH_PX}px`,
              height: `${A4_HEIGHT_PX}px`,
              background: '#ffffff',
              boxSizing: 'border-box',
              padding: PAGE_PADDING,
              overflow: 'hidden',
              fontFamily: 'Montserrat, sans-serif',
              '& .invoice-edit-control': { display: 'none' },
              '& [contenteditable]': {
                outline: 'none !important',
                backgroundColor: 'transparent !important',
              },
            }}
          >
            <PageContent blocks={pageBlocks} />
          </Box>
        ))}
      </Box>
      <Dialog
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        fullWidth
        maxWidth='sm'
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Export as PDF</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 13.5, color: '#667085', mb: 2 }}>
            You can rename the file before saving, or keep the default name.
          </Typography>
          <TextField
            fullWidth
            label='File name'
            value={exportFilename}
            onChange={(e) => setExportFilename(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setExportModalOpen(false)
                handleExportPdf(exportFilename)
              }
            }}
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position='end'>.pdf</InputAdornment>
                ),
              },
            }}
            autoFocus
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button variant='outlined' onClick={() => setExportModalOpen(false)}>
            Cancel
          </Button>
          <Button
            variant='contained'
            onClick={() => {
              setExportModalOpen(false)
              handleExportPdf(exportFilename)
            }}
          >
            Export
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default ReviewInvoice
