/*
 * Prefix Type-Ahead: a filter box at the top of XenForo's prefix menu.
 *
 * Runs beside XF.PrefixMenu on the same element and relies only on the menu's markup: rows of
 * a[data-prefix-id] inside .js-prefixMenuContent, grouped by h3.menu-header and ended by
 * hr.menu-separator. XF.PrefixMenu rebuilds that markup whenever its prefixes reload, so the
 * filter is applied again to whatever is there after each rebuild.
 *
 * Titles are matched here, against the rows themselves. Names another add-on knows a prefix by
 * come from the server, when a search URL is given. Matching is WordMatch's, with its tables
 * passed in from PHP: every word of the query must start a word of the name, after folding.
 */
((window, document) =>
{
	'use strict'

	XF.HampelPrefixTypeAhead = XF.Element.newHandler({

		options: {
			ptaThreshold: 25,
			ptaContentType: '',
			ptaSearchUrl: '',
			ptaFold: {},
			ptaSeparators: [],
			ptaDelay: 300,
			ptaMinLength: 2,
		},

		menu: null,
		menuContent: null,
		select: null,
		box: null,
		input: null,
		none: null,

		otherNames: null,
		otherNamesQuery: '',
		searchTimer: null,
		searchSequence: 0,
		openedByTouch: false,
		swallowEscapeUp: false,

		init ()
		{
			this.menu = XF.findRelativeIf('| [data-menu]', this.target)
			this.select = XF.findRelativeIf('< .js-prefixContainer | .js-prefixSelect', this.target)
			if (!this.menu || !this.select)
			{
				return
			}

			this.menuContent = this.menu.querySelector('.js-prefixMenuContent')
			this.box = this.menu.querySelector('.js-hampelPtaFilter')
			this.input = this.box ? this.box.querySelector('.js-hampelPtaInput') : null
			this.none = this.box ? this.box.querySelector('.js-hampelPtaNone') : null
			if (!this.menuContent || !this.input)
			{
				return
			}

			this.otherNames = new Map()

			XF.on(this.input, 'input', this.onInput.bind(this))
			XF.on(this.input, 'keydown', this.onKeyDown.bind(this))
			XF.on(this.input, 'keyup', this.onKeyUp.bind(this))
			XF.onDelegated(this.menuContent, 'click', '.js-hampelPtaAka', this.onAkaClick.bind(this))

			// a touch opens the menu with a pointerdown first; a keyboard does not
			const trigger = this.target.querySelector('.menuTrigger')
			if (trigger)
			{
				XF.on(trigger, 'pointerdown', e =>
				{
					this.openedByTouch = (e.pointerType === 'touch')
				})
				XF.on(trigger, 'keydown', () =>
				{
					this.openedByTouch = false
				})
			}

			XF.on(this.menu, 'menu:opened', this.onOpened.bind(this))
			XF.on(this.menu, 'menu:closed', this.onClosed.bind(this))

			new MutationObserver(this.onRebuilt.bind(this)).observe(this.menuContent, { childList: true })

			this.onRebuilt()
		},

		// ############################### menu lifecycle

		onRebuilt ()
		{
			this.box.hidden = (this.prefixIds().length < this.options.ptaThreshold)
			if (this.box.hidden)
			{
				this.input.value = ''
			}

			this.otherNames.clear()
			this.otherNamesQuery = ''
			this.filter()
		},

		onOpened ()
		{
			if (this.box.hidden || this.openedByTouch)
			{
				return
			}

			// after the menu's own focus handling, which runs on menu:complete
			setTimeout(() => this.input.focus({ preventScroll: true }), 50)
		},

		onClosed ()
		{
			this.openedByTouch = false
			if (this.input.value !== '')
			{
				this.input.value = ''
				this.filter()
			}
		},

		// ############################### input

		onInput ()
		{
			this.filter()
			this.scheduleSearch()
		},

		onKeyDown (e)
		{
			switch (e.key)
			{
				case 'ArrowDown':
					this.moveActive(1)
					e.preventDefault()
					break

				case 'ArrowUp':
					this.moveActive(-1)
					e.preventDefault()
					break

				case 'Enter':
				{
					// never submit the form the chooser sits in
					e.preventDefault()

					const visible = this.visibleLinks(false)
					const active = this.menuContent.querySelector('.is-hampelPtaActive')
					const choice = active || (visible.length === 1 ? visible[0] : null)
					if (choice)
					{
						choice.click()
					}
					break
				}

				case 'Escape':
					// with text, Escape only clears it. XenForo closes every menu on Escape's keyup
					// and an overlay on its keydown, so both are kept from going further. Without
					// text, Escape goes on and closes the menu as it would without this add-on.
					if (this.input.value !== '')
					{
						this.input.value = ''
						this.filter()
						this.swallowEscapeUp = true
						e.preventDefault()
						e.stopPropagation()
					}
					break
			}
		},

		onKeyUp (e)
		{
			if (e.key === 'Escape' && this.swallowEscapeUp)
			{
				this.swallowEscapeUp = false
				e.stopPropagation()
			}
		},

		onAkaClick (e)
		{
			const link = e.target.closest('.menu-row').querySelector('[data-prefix-id]')
			if (link)
			{
				link.click()
			}
		},

		moveActive (step)
		{
			const visible = this.visibleLinks(true)
			if (!visible.length)
			{
				return
			}

			const current = this.menuContent.querySelector('.is-hampelPtaActive')
			let index = visible.indexOf(current) + step
			if (index < 0)
			{
				index = visible.length - 1
			}
			else if (index >= visible.length)
			{
				index = 0
			}

			this.setActive(visible[index])
		},

		setActive (link)
		{
			this.menuContent.querySelectorAll('.is-hampelPtaActive').forEach(el =>
			{
				el.classList.remove('is-hampelPtaActive')
				el.removeAttribute('aria-selected')
			})

			if (link)
			{
				link.classList.add('is-hampelPtaActive')
				link.setAttribute('aria-selected', 'true')
				link.scrollIntoView({ block: 'nearest' })
			}
		},

		// ############################### matching

		fold (text)
		{
			let folded = String(text).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
			const map = this.options.ptaFold

			let output = ''
			for (const ch of folded)
			{
				output += (Object.prototype.hasOwnProperty.call(map, ch) ? map[ch] : ch)
			}

			return output
		},

		words (query)
		{
			const words = query.trim().split(/\s+/u).filter(w => w !== '').map(w => this.fold(w))

			return Array.from(new Set(words))
		},

		matches (title, words)
		{
			const name = this.fold(title)

			return words.every(word =>
				name.startsWith(word)
				|| this.options.ptaSeparators.some(sep => name.includes(sep + word))
			)
		},

		filter ()
		{
			const words = this.box.hidden ? [] : this.words(this.input.value)
			const query = this.input.value.trim()
			const otherNames = (query === this.otherNamesQuery) ? this.otherNames : new Map()

			let group = []
			let groupHeader = null
			let anyShown = false

			const closeGroup = (separator) =>
			{
				const shown = group.some(row => !row.hidden)
				if (groupHeader)
				{
					groupHeader.hidden = !shown
				}
				if (separator)
				{
					separator.hidden = !shown && words.length > 0
				}
				group = []
				groupHeader = null
			}

			for (const el of Array.from(this.menuContent.children))
			{
				if (el.matches('h3.menu-header'))
				{
					groupHeader = el
					continue
				}

				if (el.matches('hr.menu-separator'))
				{
					closeGroup(el)
					continue
				}

				const link = el.querySelector('[data-prefix-id]')
				if (!link)
				{
					continue
				}

				const prefixId = parseInt(link.dataset.prefixId, 10)
				this.setAka(el, null)

				if (!prefixId)
				{
					// (no prefix) stays, and is not counted as a match
					el.hidden = false
					continue
				}

				let show = true
				if (words.length)
				{
					show = this.matches(link.textContent, words)
					if (!show && otherNames.has(prefixId))
					{
						show = true
						this.setAka(el, otherNames.get(prefixId))
					}
				}

				el.hidden = !show
				anyShown = anyShown || show
				group.push(el)
			}
			closeGroup(null)

			if (this.none)
			{
				this.none.hidden = !words.length || anyShown
			}

			const active = this.menuContent.querySelector('.is-hampelPtaActive')
			if (!words.length || (active && active.closest('.menu-row').hidden))
			{
				this.setActive(null)
			}
		},

		setAka (row, name)
		{
			let aka = row.querySelector('.js-hampelPtaAka')
			if (name === null)
			{
				if (aka)
				{
					aka.remove()
				}
				return
			}

			if (!aka)
			{
				aka = XF.createElement('span', { className: 'hampelPtaAka js-hampelPtaAka' })
				row.append(aka)
			}
			aka.textContent = name
		},

		prefixIds ()
		{
			return Array.from(this.select.querySelectorAll('option'))
				.map(opt => parseInt(opt.value, 10))
				.filter(id => id > 0)
		},

		visibleLinks (includeNone)
		{
			return Array.from(this.menuContent.querySelectorAll('.menu-row'))
				.filter(row => !row.hidden)
				.map(row => row.querySelector('[data-prefix-id]'))
				.filter(link => link && (includeNone || parseInt(link.dataset.prefixId, 10) > 0))
		},

		// ############################### other names, from the server

		scheduleSearch ()
		{
			clearTimeout(this.searchTimer)

			const query = this.input.value.trim()
			if (!this.options.ptaSearchUrl || [...query].length < this.options.ptaMinLength)
			{
				return
			}

			this.searchTimer = setTimeout(() => this.search(query), this.options.ptaDelay)
		},

		search (query)
		{
			const sequence = ++this.searchSequence

			XF.ajax(
				'POST',
				this.options.ptaSearchUrl,
				{
					content_type: this.options.ptaContentType,
					q: query,
					prefix_ids: this.prefixIds(),
				},
				data =>
				{
					// a later search has been sent, or the box has moved on
					if (sequence !== this.searchSequence || this.input.value.trim() !== query)
					{
						return
					}

					this.otherNames = new Map()
					for (const match of (data.matches || []))
					{
						this.otherNames.set(parseInt(match.id, 10), String(match.name))
					}
					this.otherNamesQuery = query
					this.filter()
				},
				{ skipDefault: true, skipError: true, global: false },
			)
		},
	})

	XF.Element.register('hampel-prefix-type-ahead', 'XF.HampelPrefixTypeAhead')
})(window, document)
