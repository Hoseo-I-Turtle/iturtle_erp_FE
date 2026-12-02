import { ListFilter } from 'lucide-react'
import { FilterSelect } from '../../../components/ui'
import type { LibraryData, LibrarySort } from '../../../api/content'
import s from '../LibraryPage.module.css'

const SORTS: readonly LibrarySort[] = ['최신순', '댓글 많은 순', '제목순']

// @jemin6372
/** 자료실 거르기 칸의 현재 값과 바꾸는 함수를 묶는다. LibraryPage 가 만들어 LibraryFilters 에 넘긴다. */
export type LibraryFilterState = {
  tag: string
  setTag: (v: string) => void
  project: string
  setProject: (v: string) => void
  author: string
  setAuthor: (v: string) => void
  fileType: string
  setFileType: (v: string) => void
  sort: LibrarySort
  setSort: (v: LibrarySort) => void
}

/** LibraryFilters 가 받는 값(거르기 상태 · 고를 수 있는 선택지)을 정한다. */
type Props = { f: LibraryFilterState; options: LibraryData['options'] }

/** 태그 · 프로젝트 · 작성자 · 파일 형식 거르기와 정렬 선택 칸을 그린다. LibraryPage 가 쓴다. */
export function LibraryFilters({ f, options }: Props) {
  const { tags: allTags, projects: allProjects, authors: allAuthors, types: allTypes } = options
  return (
    <div className={s.filters}>
      <FilterSelect label="태그" value={f.tag} options={allTags} onChange={f.setTag} />
      <FilterSelect label="프로젝트" value={f.project} options={allProjects} onChange={f.setProject} />
      <FilterSelect label="작성자" value={f.author} options={allAuthors} onChange={f.setAuthor} />
      <FilterSelect label="파일 형식" value={f.fileType} options={allTypes} onChange={f.setFileType} />
      <button
        type="button"
        className={s.sort}
        onClick={() => f.setSort(SORTS[(SORTS.indexOf(f.sort) + 1) % SORTS.length])}
      >
        <ListFilter size={16} />
        {f.sort}
      </button>
    </div>
  )
}
