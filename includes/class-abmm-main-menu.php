<?php
/**
 * "Use as my main menu": show an Ashbi menu wherever the theme draws its main
 * menu, by swapping it in as the page is built. The theme's settings, menus and
 * templates are never changed, so undo is instant and complete.
 *
 * @package Ashbi_Mega_Menu
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class ABMM_Main_Menu {

	/**
	 * Option holding the choice: menu_id, type, location, theme (stylesheet), set_at, set_by. Not autoloaded.
	 */
	const OPTION = 'abmm_main_menu';

	/**
	 * Classic theme menu locations that mean "main menu", in pick order.
	 */
	const CLASSIC_LOCATIONS = array( 'primary', 'main', 'header', 'menu-1', 'main-menu', 'primary-menu' );

	/**
	 * @var ABMM_Main_Menu|null
	 */
	private static $instance = null;

	/**
	 * Header-area answers per template-part slug, for this request.
	 *
	 * @var array<string,bool>
	 */
	private $header_parts = array();

	/**
	 * This request's status(), worked out once.
	 *
	 * @var array|null
	 */
	private $status_cache = null;

	/**
	 * This request's preview_menu_id(), worked out once.
	 *
	 * @var string|null
	 */
	private $preview_cache = null;

	/**
	 * Rendered slot HTML per menu ID, for this request.
	 *
	 * @var array<string,string>
	 */
	private $html_cache = array();

	/**
	 * Open template parts while a page renders: true for a header part whose Navigation block is not yet replaced, false otherwise.
	 *
	 * @var bool[]
	 */
	private $parts = array();

	/**
	 * How many times the menu went into the theme's spot on this page.
	 *
	 * @var int
	 */
	private $placed = 0;

	/**
	 * @return ABMM_Main_Menu
	 */
	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * Public so tests can start from a clean request; the plugin uses instance().
	 */
	public function __construct() {
		if ( function_exists( 'add_filter' ) ) {
			add_filter( 'pre_wp_nav_menu', array( $this, 'filter_nav_menu' ), 20, 2 );
			add_filter( 'has_nav_menu', array( $this, 'filter_has_nav_menu' ), 10, 2 );
			add_filter( 'render_block_data', array( $this, 'enter_block' ) );
			add_filter( 'pre_render_block', array( $this, 'pre_render_block' ), 10, 2 );
			add_filter( 'render_block', array( $this, 'filter_block' ), 10, 2 );
			add_action( 'wp_enqueue_scripts', array( $this, 'enqueue_theme_css' ) );
			add_action( 'template_redirect', array( $this, 'send_preview_headers' ) );
		}
	}

	/**
	 * Link that shows the home page with this menu as the main menu, to the admin who opens it only.
	 *
	 * @param string $menu_id Menu ID.
	 */
	public function preview_url( $menu_id ) {
		return add_query_arg(
			array(
				'abmm_preview_main' => (string) $menu_id,
				'_abmmnonce'        => wp_create_nonce( 'abmm_preview_main_' . $menu_id ),
			),
			home_url( '/' )
		);
	}

	/**
	 * The menu being previewed on this request, or '' (anyone but a logged-in administrator with a valid link gets '').
	 */
	public function preview_menu_id() {
		if ( null === $this->preview_cache ) {
			$this->preview_cache = $this->find_preview_menu_id();
		}
		return $this->preview_cache;
	}

	/**
	 * preview_menu_id(), uncached.
	 */
	private function find_preview_menu_id() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Verified below with wp_verify_nonce().
		if ( ! isset( $_GET['abmm_preview_main'], $_GET['_abmmnonce'] ) || ! is_string( $_GET['abmm_preview_main'] ) || ! is_string( $_GET['_abmmnonce'] ) ) {
			return '';
		}
		$menu_id = sanitize_text_field( wp_unslash( $_GET['abmm_preview_main'] ) );
		$nonce   = sanitize_text_field( wp_unslash( $_GET['_abmmnonce'] ) );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		if ( '' === $menu_id || ! is_user_logged_in() || ! current_user_can( 'manage_options' ) || ! wp_verify_nonce( $nonce, 'abmm_preview_main_' . $menu_id ) || ! $this->menu_exists( $menu_id ) ) {
			return '';
		}
		return $menu_id;
	}

	/**
	 * A preview must never be stored by a page cache.
	 */
	public function send_preview_headers() {
		if ( '' !== $this->preview_menu_id() && '' !== $this->swap_menu_id() ) {
			nocache_headers();
		}
	}

	/**
	 * The menu to show in the theme's main menu spot on this request, or ''.
	 */
	public function swap_menu_id() {
		if ( is_admin() || ( function_exists( 'wp_is_json_request' ) && wp_is_json_request() ) || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || ( function_exists( 'is_feed' ) && is_feed() ) ) {
			return '';
		}
		$preview = $this->preview_menu_id();
		if ( '' !== $preview ) {
			return $preview;
		}
		// Sites that never use the feature skip the theme lookups below.
		if ( null === $this->stored() ) {
			return '';
		}
		$status = $this->cached_status();
		return $status['active'] ? $status['menu_id'] : '';
	}

	/**
	 * The Ashbi menu as it goes into the theme's spot, or '' when it renders nothing.
	 *
	 * @param string $menu_id Menu ID.
	 */
	public function menu_html( $menu_id ) {
		$menu_id = (string) $menu_id;
		if ( '' === $menu_id ) {
			return '';
		}
		if ( ! isset( $this->html_cache[ $menu_id ] ) ) {
			$context = function_exists( 'abmm_contextual_navigation_enabled' ) && abmm_contextual_navigation_enabled() ? 'page' : '';
			$html    = (string) ABMM_Frontend::instance()->render(
				$menu_id,
				array(
					'context' => $context,
					'slot'    => true,
				)
			);
			$this->html_cache[ $menu_id ] = '' === trim( $html ) ? '' : '<div class="abmm-main-menu-slot">' . $html . '</div>';
		}
		return $this->html_cache[ $menu_id ];
	}

	/**
	 * Classic themes: print the Ashbi menu for the main location (once per page).
	 *
	 * @param string|null $output Output from earlier filters, or null.
	 * @param object      $args   wp_nav_menu() arguments.
	 * @return string|null
	 */
	public function filter_nav_menu( $output, $args ) {
		if ( null !== $output || ! is_object( $args ) || ! $this->is_classic_main( (string) ( $args->theme_location ?? '' ) ) ) {
			return $output;
		}
		// Themes such as Astra print the location twice (a desktop copy and a phone drawer copy,
		// one hidden at a time): each copy gets the menu, or phone visitors open an empty drawer.
		$html = $this->place( $this->swap_menu_id() );
		return '' === $html ? $output : $html;
	}

	/**
	 * Classic themes: report the main location as having a menu, so themes that check still print it.
	 *
	 * @param bool   $has      Whether the location has a menu.
	 * @param string $location Location.
	 */
	public function filter_has_nav_menu( $has, $location ) {
		if ( $this->is_classic_main( (string) $location ) && '' !== $this->menu_html( $this->swap_menu_id() ) ) {
			return true;
		}
		return $has;
	}

	/**
	 * Block themes: note when a template part starts rendering.
	 *
	 * @param array $parsed Parsed block.
	 * @return array
	 */
	public function enter_block( $parsed ) {
		if ( is_array( $parsed ) && 'core/template-part' === ( $parsed['blockName'] ?? '' ) ) {
			$this->parts[] = '' !== $this->swap_menu_id() && $this->is_header_part( (string) ( $parsed['attrs']['slug'] ?? '' ) );
		}
		return $parsed;
	}

	/**
	 * Block themes: put the Ashbi menu in place of the first Navigation block of each
	 * header part before core renders it, so core's Navigation render (its scripts,
	 * styles and fallback menu lookups) never runs for it.
	 *
	 * Short-circuiting skips that block's render_block_data and render_block filters
	 * only; template parts are never short-circuited, so enter_block() and
	 * filter_block() still open and close every part.
	 *
	 * @param string|null $pre    Output from earlier filters, or null.
	 * @param array       $parsed Parsed block.
	 * @return string|null
	 */
	public function pre_render_block( $pre, $parsed ) {
		if ( null !== $pre ) {
			return $pre;
		}
		$html = $this->header_navigation( $parsed );
		return '' === $html ? null : $html;
	}

	/**
	 * Block themes: close template parts; replace the first Navigation block of a header
	 * part that pre_render_block() left alone (another plugin answered it first, say).
	 *
	 * @param string $content Rendered block.
	 * @param array  $block   Parsed block.
	 * @return string
	 */
	public function filter_block( $content, $block ) {
		if ( is_array( $block ) && 'core/template-part' === ( $block['blockName'] ?? '' ) ) {
			array_pop( $this->parts );
			return $content;
		}
		$html = $this->header_navigation( $block );
		return '' === $html ? $content : $html;
	}

	/**
	 * The Ashbi menu for this block when it is the first Navigation block of the open
	 * header part and the swap is on, or ''. Marks the part as done.
	 *
	 * @param array $block Parsed block.
	 */
	private function header_navigation( $block ) {
		$name = is_array( $block ) ? (string) ( $block['blockName'] ?? '' ) : '';
		if ( 'core/navigation' !== $name || ! $this->parts || true !== end( $this->parts ) ) {
			return '';
		}
		$menu_id = $this->swap_menu_id();
		if ( '' === $menu_id || 'block' !== $this->cached_status()['target']['type'] ) {
			return '';
		}
		$html = $this->place( $menu_id );
		if ( '' !== $html ) {
			$this->parts[ array_key_last( $this->parts ) ] = false;
		}
		return $html;
	}

	/**
	 * The menu for one spot on the page: the first uses the render already made, later
	 * ones are rendered again so element IDs stay unique.
	 *
	 * @param string $menu_id Menu ID.
	 */
	private function place( $menu_id ) {
		$html = $this->menu_html( $menu_id );
		if ( '' !== $html && $this->placed > 0 ) {
			unset( $this->html_cache[ (string) $menu_id ] );
			$html = $this->menu_html( $menu_id );
		}
		if ( '' !== $html ) {
			++$this->placed;
		}
		return $html;
	}

	/**
	 * Theme fixes (widen the spot, hide an old phone button), only while the swap is on.
	 */
	public function enqueue_theme_css() {
		if ( '' !== $this->swap_menu_id() ) {
			wp_enqueue_style( 'abmm-main-menu-themes', ABMM_PLUGIN_URL . 'assets/css/main-menu-themes.css', array(), ABMM_VERSION );
		}
	}

	/**
	 * Whether this classic location is the main menu and the swap is on.
	 *
	 * @param string $location Location.
	 */
	private function is_classic_main( $location ) {
		if ( '' === $location || '' === $this->swap_menu_id() ) {
			return false;
		}
		$target = $this->cached_status()['target'];
		return 'classic' === $target['type'] && $location === $target['location'];
	}

	/**
	 * status(), once per request. Elementor Pro decides whether it draws the header
	 * from the main query, so an answer worked out before the query ran (the `wp`
	 * action) is used but not kept.
	 */
	private function cached_status() {
		if ( null !== $this->status_cache ) {
			return $this->status_cache;
		}
		$status = $this->status();
		if ( ! function_exists( 'did_action' ) || did_action( 'wp' ) ) {
			$this->status_cache = $status;
		}
		return $status;
	}

	/**
	 * Where the theme draws its main menu.
	 *
	 * @return array{type:string, location:string, label:string} type is classic, block or '' (none found).
	 */
	public function target() {
		$none   = array(
			'type'     => '',
			'location' => '',
			'label'    => '',
		);
		$target = $none;
		if ( $this->builder_header() ) {
			$target = $none;
		} elseif ( function_exists( 'wp_is_block_theme' ) && wp_is_block_theme() ) {
			if ( $this->header_has_navigation() ) {
				$target = array(
					'type'     => 'block',
					'location' => 'header',
					'label'    => __( 'the Navigation block in your Header', 'ashbi-mega-menu' ),
				);
			}
		} else {
			$locations = function_exists( 'get_registered_nav_menus' ) ? (array) get_registered_nav_menus() : array();
			foreach ( self::CLASSIC_LOCATIONS as $location ) {
				if ( isset( $locations[ $location ] ) ) {
					$target = array(
						'type'     => 'classic',
						'location' => $location,
						/* translators: %s: the theme's name for its menu location, such as "Primary". */
						'label'    => sprintf( __( 'your theme\'s “%s” menu', 'ashbi-mega-menu' ), (string) $locations[ $location ] ),
					);
					break;
				}
			}
		}
		/**
		 * Filters where "Use as my main menu" puts the menu.
		 *
		 * Return type '' to hide the button, or a classic location the theme
		 * really prints in its header.
		 *
		 * @param array $target { type: classic|block|'', location, label }.
		 */
		$target = apply_filters( 'abmm_main_menu_target', $target );
		if ( ! is_array( $target ) || ! in_array( $target['type'] ?? '', array( 'classic', 'block', '' ), true ) ) {
			return $none;
		}
		return array(
			'type'     => (string) $target['type'],
			'location' => '' === $target['type'] ? '' : (string) ( $target['location'] ?? '' ),
			'label'    => '' === $target['type'] ? '' : (string) ( $target['label'] ?? '' ),
		);
	}

	/**
	 * Whether a template part is a header: its area is header, or it is the theme's "header" part.
	 *
	 * @param string $slug Template part slug.
	 */
	public function is_header_part( $slug ) {
		$slug = (string) $slug;
		if ( '' === $slug ) {
			return false;
		}
		if ( ! array_key_exists( $slug, $this->header_parts ) ) {
			$part                        = function_exists( 'get_block_template' ) ? get_block_template( get_stylesheet() . '//' . $slug, 'wp_template_part' ) : null;
			$this->header_parts[ $slug ] = $part ? 'header' === ( $part->area ?? '' ) : 'header' === $slug;
		}
		return $this->header_parts[ $slug ];
	}

	/**
	 * The stored choice, or null.
	 *
	 * @return array{menu_id:string, type:string, location:string, theme:string, set_at:int, set_by:int}|null theme is '' for choices saved before it was stored.
	 */
	public function stored() {
		$value = get_option( self::OPTION, null );
		if ( ! is_array( $value ) || empty( $value['menu_id'] ) ) {
			return null;
		}
		return array(
			'menu_id'  => (string) $value['menu_id'],
			'type'     => (string) ( $value['type'] ?? '' ),
			'location' => (string) ( $value['location'] ?? '' ),
			'theme'    => (string) ( $value['theme'] ?? '' ),
			'set_at'   => (int) ( $value['set_at'] ?? 0 ),
			'set_by'   => (int) ( $value['set_by'] ?? 0 ),
		);
	}

	/**
	 * Whether the stored choice applies now, and if not, why.
	 *
	 * @return array{set:bool, active:bool, menu_id:string, reason:string, target:array}
	 */
	public function status() {
		$stored = $this->stored();
		$target = $this->target();
		if ( null === $stored ) {
			return array(
				'set'     => false,
				'active'  => false,
				'menu_id' => '',
				'reason'  => '',
				'target'  => $target,
			);
		}
		$reason = '';
		if ( ! $this->menu_exists( $stored['menu_id'] ) ) {
			$reason = 'missing';
		} elseif ( '' === $target['type'] || $target['type'] !== $stored['type'] || $target['location'] !== $stored['location'] || $this->theme_changed( $stored['theme'] ) ) {
			$reason = 'theme';
		}
		return array(
			'set'     => true,
			'active'  => '' === $reason,
			'menu_id' => $stored['menu_id'],
			'reason'  => $reason,
			'target'  => $target,
		);
	}

	/**
	 * Whether the active theme differs from the one the choice was saved with. A
	 * choice saved before the theme was stored ('') counts as matching.
	 *
	 * @param string $theme Stored stylesheet.
	 */
	private function theme_changed( $theme ) {
		return '' !== $theme && function_exists( 'get_stylesheet' ) && (string) get_stylesheet() !== $theme;
	}

	/**
	 * Make a menu the main menu, for the current target.
	 *
	 * @param string $menu_id Menu ID.
	 * @param int    $user_id Who set it.
	 */
	public function save( $menu_id, $user_id ) {
		$target = $this->target();
		update_option(
			self::OPTION,
			array(
				'menu_id'  => (string) $menu_id,
				'type'     => $target['type'],
				'location' => $target['location'],
				'theme'    => function_exists( 'get_stylesheet' ) ? (string) get_stylesheet() : '',
				'set_at'   => time(),
				'set_by'   => (int) $user_id,
			),
			false
		);
		$this->forget();
	}

	/**
	 * Drop this request's cached answers after a change.
	 */
	private function forget() {
		$this->status_cache  = null;
		$this->preview_cache = null;
		$this->html_cache    = array();
	}

	/**
	 * Undo: nothing is the main menu, so the theme's own menu shows.
	 */
	public function clear() {
		delete_option( self::OPTION );
		$this->forget();
	}

	/**
	 * Admin action: make this menu the main menu.
	 *
	 * @param string $menu_id Menu ID.
	 * @param int    $user_id Who is setting it.
	 * @return array|WP_Error state(), or why it can't be set.
	 */
	public function set_from_request( $menu_id, $user_id ) {
		$menu_id = (string) $menu_id;
		if ( ! $this->menu_exists( $menu_id ) ) {
			return new WP_Error( 'abmm_main_menu_missing', __( 'That menu no longer exists. Reload the page and try again.', 'ashbi-mega-menu' ) );
		}
		if ( '' === $this->target()['type'] ) {
			return new WP_Error( 'abmm_main_menu_no_target', __( 'Your theme has no main menu spot this plugin can find. Use the block, widget or shortcode instead.', 'ashbi-mega-menu' ) );
		}
		$menus     = ABMM_Data::instance()->get_all();
		$readiness = ABMM_Data::instance()->readiness( $menus[ $menu_id ] );
		if ( empty( $readiness['ready'] ) ) {
			$first = (string) ( $readiness['issues'][0]['message'] ?? __( 'this menu needs attention', 'ashbi-mega-menu' ) );
			/* translators: %s: the first problem on the menu's checklist. */
			return new WP_Error( 'abmm_main_menu_not_ready', sprintf( __( 'Fix the checklist first: %s', 'ashbi-mega-menu' ), $first ) );
		}
		$this->save( $menu_id, (int) $user_id );
		$this->mark_changed();
		return $this->state();
	}

	/**
	 * Admin action: undo, so the theme's own menu shows again.
	 *
	 * @return array state().
	 */
	public function unset_from_request() {
		$this->clear();
		$this->mark_changed();
		return $this->state();
	}

	/**
	 * What the admin screens show.
	 *
	 * @return array{menu_id:string, active:bool, reason:string, reason_text:string, target_label:string}
	 */
	public function state() {
		$status  = $this->status();
		$reasons = array(
			'missing' => __( 'the menu was archived or deleted', 'ashbi-mega-menu' ),
			'theme'   => __( 'your theme changed', 'ashbi-mega-menu' ),
		);
		return array(
			'menu_id'      => $status['menu_id'],
			'active'       => $status['active'],
			'reason'       => $status['reason'],
			'reason_text'  => $reasons[ $status['reason'] ] ?? '',
			'target_label' => $status['target']['label'],
		);
	}

	/**
	 * Page caches must show the change.
	 */
	private function mark_changed() {
		if ( class_exists( 'ABMM_Cache' ) ) {
			ABMM_Cache::instance()->mark_changed();
		}
	}

	/**
	 * Whether an active (not archived) menu with this ID exists.
	 *
	 * @param string $menu_id Menu ID.
	 */
	public function menu_exists( $menu_id ) {
		$menus = ABMM_Data::instance()->get_all();
		return '' !== (string) $menu_id && isset( $menus[ (string) $menu_id ] ) && is_array( $menus[ (string) $menu_id ] );
	}

	/**
	 * Whether a header template part of the block theme contains a Navigation block.
	 */
	private function header_has_navigation() {
		$parts = array();
		if ( function_exists( 'get_block_template' ) ) {
			$header = get_block_template( get_stylesheet() . '//header', 'wp_template_part' );
			if ( $header && 'header' === ( $header->area ?? '' ) ) {
				$parts[] = $header;
			}
		}
		if ( function_exists( 'get_block_templates' ) ) {
			$parts = array_merge( $parts, (array) get_block_templates( array( 'area' => 'header' ), 'wp_template_part' ) );
		}
		foreach ( $parts as $part ) {
			if ( is_object( $part ) && $this->contains_navigation( parse_blocks( (string) ( $part->content ?? '' ) ) ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether parsed blocks contain a core/navigation block at any depth, following
	 * patterns (Twenty Twenty-Five's header part only holds one), synced patterns and
	 * nested template parts.
	 *
	 * The swap is narrower than this check for nested template parts: it replaces a
	 * Navigation block only when the closest template part around it is a header part
	 * (see enter_block()), so a Navigation block inside a non-header part nested in the
	 * header is found here but keeps rendering.
	 *
	 * @param array $blocks Parsed blocks.
	 * @param array $seen   References already followed, so a pattern that includes itself ends.
	 */
	private function contains_navigation( $blocks, $seen = array() ) {
		foreach ( (array) $blocks as $block ) {
			if ( ! is_array( $block ) ) {
				continue;
			}
			$name = (string) ( $block['blockName'] ?? '' );
			if ( 'core/navigation' === $name ) {
				return true;
			}
			$inner = $this->referenced_blocks( $name, (array) ( $block['attrs'] ?? array() ), $seen );
			if ( null !== $inner && $this->contains_navigation( $inner['blocks'], $inner['seen'] ) ) {
				return true;
			}
			if ( $this->contains_navigation( $block['innerBlocks'] ?? array(), $seen ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The blocks a pattern, synced pattern or template part block stands for.
	 *
	 * @param string $name  Block name.
	 * @param array  $attrs Block attributes.
	 * @param array  $seen  References already followed.
	 * @return array{blocks:array, seen:array}|null
	 */
	private function referenced_blocks( $name, $attrs, $seen ) {
		$content = null;
		$key     = '';
		if ( 'core/pattern' === $name && ! empty( $attrs['slug'] ) && class_exists( 'WP_Block_Patterns_Registry' ) ) {
			$key     = 'pattern:' . $attrs['slug'];
			$pattern = WP_Block_Patterns_Registry::get_instance()->get_registered( (string) $attrs['slug'] );
			$content = is_array( $pattern ) ? (string) ( $pattern['content'] ?? '' ) : null;
		} elseif ( 'core/block' === $name && ! empty( $attrs['ref'] ) && function_exists( 'get_post' ) ) {
			$key  = 'block:' . (int) $attrs['ref'];
			$post = get_post( (int) $attrs['ref'] );
			$content = $post && 'wp_block' === ( $post->post_type ?? '' ) ? (string) $post->post_content : null;
		} elseif ( 'core/template-part' === $name && ! empty( $attrs['slug'] ) && function_exists( 'get_block_template' ) ) {
			$theme = ! empty( $attrs['theme'] ) ? (string) $attrs['theme'] : get_stylesheet();
			$key   = 'part:' . $theme . '//' . $attrs['slug'];
			$part  = get_block_template( $theme . '//' . $attrs['slug'], 'wp_template_part' );
			$content = $part ? (string) ( $part->content ?? '' ) : null;
		}
		if ( null === $content || isset( $seen[ $key ] ) || count( $seen ) >= 10 ) {
			return null;
		}
		$seen[ $key ] = true;
		return array(
			'blocks' => parse_blocks( $content ),
			'seen'   => $seen,
		);
	}

	/**
	 * Whether Elementor Pro's theme builder draws the header (so the theme's menu spot never shows).
	 */
	private function builder_header() {
		$module = '\ElementorPro\Modules\ThemeBuilder\Module';
		if ( ! class_exists( $module ) || ! method_exists( $module, 'instance' ) ) {
			return false;
		}
		try {
			$manager = $module::instance()->get_conditions_manager();
			return method_exists( $manager, 'get_documents_for_location' ) && ! empty( $manager->get_documents_for_location( 'header' ) );
		} catch ( \Throwable $e ) {
			return false;
		}
	}
}
