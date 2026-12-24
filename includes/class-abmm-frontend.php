<?php
/**
 * Frontend rendering of mega menus.
 *
 * @package Ashbi_Mega_Menu
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class ABMM_Frontend {

	/**
	 * @var ABMM_Frontend|null
	 */
	private static $instance = null;

	/**
	 * @var bool
	 */
	private $assets_enqueued = false;

	/**
	 * Request-local render counter used to keep DOM IDs unique.
	 *
	 * @var int
	 */
	private $render_sequence = 0;

	/**
	 * Menus rendered on this page, for the toolbar's "Edit mega menu" link.
	 *
	 * @var array<string,string> Menu ID => title.
	 */
	private $rendered = array();

	/**
	 * Whether the toolbar was already built on this page.
	 *
	 * @var bool
	 */
	private $toolbar_built = false;

	/**
	 * Whether the toolbar got its "Edit mega menu" link when it was built.
	 *
	 * @var bool
	 */
	private $toolbar_link_added = false;

	/**
	 * Whether the current render is the editor's device preview.
	 *
	 * @var bool
	 */
	private $preview_mode = false;

	/**
	 * @return ABMM_Frontend
	 */
	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * Runs in the page head. Only remembers the tap: the menu script acts on it.
	 */
	const EARLY_TAP_SCRIPT = '(function(d){d.addEventListener("click",function(e){var t=e.target,b=t&&t.closest&&t.closest(".emm-nav__toggle,.abmm-nav__toggle"),h=b&&b.closest(".emm-header,.abmm-header");if(h&&!h.__easyMegaMenuInitialized&&!h.__ashbiMegaMenuInitialized){d.__abmmEarlyTap=b;}},true);})(document);';

	private function __construct() {
		add_action( 'wp_enqueue_scripts', array( $this, 'register_assets' ) );
		add_action( 'wp_head', array( $this, 'print_early_tap_script' ), 1 );
		add_filter( 'script_loader_tag', array( $this, 'add_nitropack_exclusion_attribute' ), 10, 3 );
		add_action( 'admin_bar_menu', array( $this, 'admin_bar_edit_link' ), 85 );
		// Just before the toolbar's own wp_footer fallback at 1000.
		add_action( 'wp_footer', array( $this, 'late_toolbar_link' ), 999 );
	}

	/**
	 * Add "Edit mega menu" to the toolbar on pages that show a menu, so the
	 * person looking at the site can jump straight to that menu's editor.
	 * Themes that call wp_body_open() build the toolbar before their header, so
	 * no menu has rendered yet; late_toolbar_link() adds the link for those.
	 *
	 * @param WP_Admin_Bar $admin_bar Toolbar.
	 */
	public function admin_bar_edit_link( $admin_bar ) {
		if ( is_admin() ) {
			return;
		}
		$this->toolbar_built = true;
		if ( ! $this->rendered || ! current_user_can( 'manage_options' ) ) {
			return;
		}
		foreach ( $this->edit_link_nodes() as $node ) {
			$admin_bar->add_node( $node );
		}
		$this->toolbar_link_added = true;
	}

	/**
	 * Add the link in the browser when the toolbar was printed before any menu
	 * rendered. The toolbar's script binds its dropdowns on DOMContentLoaded,
	 * so a link with several menus still opens like any other.
	 */
	public function late_toolbar_link() {
		if ( ! $this->toolbar_built || $this->toolbar_link_added || ! $this->rendered || ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$nodes = $this->edit_link_nodes();
		$top   = array_shift( $nodes );
		$items = '';
		foreach ( $nodes as $node ) {
			$items .= sprintf( '<li id="wp-admin-bar-%s"><a class="ab-item" href="%s">%s</a></li>', esc_attr( $node['id'] ), esc_url( $node['href'] ), $node['title'] );
		}
		$html = sprintf(
			'<li id="wp-admin-bar-%1$s"%2$s><a class="ab-item" href="%3$s"%4$s>%5$s</a>%6$s</li>',
			esc_attr( $top['id'] ),
			$items ? ' class="menupop"' : '',
			esc_url( $top['href'] ),
			$items ? ' aria-haspopup="true"' : '',
			$top['title'],
			$items ? '<div class="ab-sub-wrapper"><ul id="wp-admin-bar-' . esc_attr( $top['id'] ) . '-default" class="ab-submenu">' . $items . '</ul></div>' : ''
		);
		wp_print_inline_script_tag( '(function(){var list=document.getElementById("wp-admin-bar-root-default");if(list){list.insertAdjacentHTML("beforeend",' . wp_json_encode( $html ) . ');}})();' );
	}

	/**
	 * The toolbar entries for the menus rendered on this page: the main link,
	 * then one child per menu when there are several.
	 *
	 * @return array[] Toolbar nodes with escaped titles.
	 */
	private function edit_link_nodes() {
		$link   = function ( $menu_id ) {
			return add_query_arg( array( 'page' => 'ashbi-mega-menu', 'edit' => rawurlencode( $menu_id ) ), admin_url( 'admin.php' ) );
		};
		$single = 1 === count( $this->rendered );
		$nodes  = array(
			array(
				'id'    => 'abmm-edit-menu',
				'title' => '<span class="ab-icon dashicons dashicons-menu-alt" aria-hidden="true"></span>' . esc_html__( 'Edit mega menu', 'ashbi-mega-menu' ),
				'href'  => $single ? $link( (string) array_key_first( $this->rendered ) ) : admin_url( 'admin.php?page=ashbi-mega-menu' ),
			),
		);
		if ( $single ) {
			return $nodes;
		}
		foreach ( $this->rendered as $menu_id => $title ) {
			$nodes[] = array(
				'parent' => 'abmm-edit-menu',
				'id'     => 'abmm-edit-menu-' . substr( md5( $menu_id ), 0, 10 ),
				'title'  => esc_html( '' !== $title ? $title : $menu_id ),
				'href'   => $link( $menu_id ),
			);
		}
		return $nodes;
	}

	/**
	 * Keep a tap on the phone menu button made before the menu script has run.
	 * The button shows long before a slow phone runs the footer script, and the
	 * tap was lost. The menu script replays it once when it sets the header up.
	 *
	 * @return void
	 */
	public function print_early_tap_script() {
		if ( ABMM_Data::instance()->get_all() ) {
			wp_print_inline_script_tag( self::EARLY_TAP_SCRIPT, array( 'nitro-exclude' => true ) );
		}
	}

	/**
	 * Keep the interactive menu script outside NitroPack's delayed resource loader.
	 *
	 * NitroPack documents the boolean nitro-exclude attribute as the developer-side
	 * mechanism for scripts that must bind before the visitor's first interaction.
	 * Other optimizers and browsers safely ignore the unknown boolean attribute.
	 *
	 * @param string $tag    Complete script tag.
	 * @param string $handle Registered WordPress script handle.
	 * @param string $src    Script source URL.
	 * @return string
	 */
	public function add_nitropack_exclusion_attribute( $tag, $handle, $src = '' ) {
		if ( 'abmm-frontend' !== $handle || false !== stripos( $tag, ' nitro-exclude' ) ) {
			return $tag;
		}

		$excluded_tag = preg_replace( '/<script\b/i', '<script nitro-exclude', $tag, 1 );
		return is_string( $excluded_tag ) ? $excluded_tag : $tag;
	}

	/**
	 * Register front assets and queue the stylesheet early enough for wp_head.
	 *
	 * Elementor renders template shortcodes after wp_head. Waiting until render()
	 * to enqueue the stylesheet makes WordPress print it in the footer, causing
	 * an unstyled header and a large layout shift on first paint. The script can
	 * remain conditional because it is intentionally loaded in the footer. Sites
	 * without any saved menus do not need the early stylesheet.
	 */
	public function register_assets() {
		wp_register_style(
			'abmm-frontend',
			ABMM_PLUGIN_URL . 'assets/css/frontend.css',
			array(),
			ABMM_VERSION
		);

		// The shared Ashbi kit (prefix abmmk) and the family looks, for menus that use one.
		wp_register_style( 'abmm-kit', ABMM_PLUGIN_URL . 'assets/ashbi-ui/front.css', array(), ABMM_VERSION );
		wp_register_style( 'abmm-looks', ABMM_PLUGIN_URL . 'assets/css/looks.css', array( 'abmm-frontend', 'abmm-kit' ), ABMM_VERSION );

		wp_register_script(
			'abmm-frontend',
			ABMM_PLUGIN_URL . 'assets/js/frontend.js',
			array(),
			ABMM_VERSION,
			true
		);
		wp_localize_script( 'abmm-frontend', 'abmmRuntime', array( 'publicDistribution' => defined( 'ABMM_PUBLIC_DISTRIBUTION' ) && ABMM_PUBLIC_DISTRIBUTION, 'searchStrings' => abmm_menu_search_strings() ) );

		// Classic menus bring their own stylesheet (see ABMM_Classic).
		$has_native = false;
		foreach ( ABMM_Data::instance()->get_all() as $menu ) {
			if ( ! class_exists( 'ABMM_Classic' ) || ! ABMM_Classic::is_classic( $menu ) ) {
				if ( ! $has_native ) {
					wp_enqueue_style( 'abmm-frontend' );
					$has_native = true;
				}
				// Family looks load in the head too, for the same layout-shift reason.
				if ( '' !== ABMM_Data::resolve_look( $menu['settings'] ?? array() )['look'] ) {
					$this->enqueue_family_assets();
					break;
				}
			}
		}
		// Fonts and dropdown heights chosen per menu (nothing when none are set).
		$style_css = class_exists( 'ABMM_Style' ) && class_exists( 'ABMM_Classic' ) ? ABMM_Style::site_css( false ) : '';
		if ( '' !== $style_css ) {
			wp_add_inline_style( 'abmm-frontend', $style_css );
		}
	}

	/**
	 * Queue the kit and the family looks (a menu or a placement uses a family look).
	 */
	public function enqueue_family_assets() {
		wp_enqueue_style( 'abmm-kit' );
		wp_enqueue_style( 'abmm-looks' );
	}

	/**
	 * Enqueue assets once when a menu is rendered.
	 */
	public function enqueue_assets() {
		if ( $this->assets_enqueued ) {
			return;
		}
		wp_enqueue_style( 'abmm-frontend' );
		wp_enqueue_script( 'abmm-frontend' );
		$this->assets_enqueued = true;
	}

	/**
	 * Render a full menu by ID.
	 *
	 * @param string $menu_id Menu ID.
	 * @param array  $args    Optional args.
	 * @return string HTML
	 */
	public function render( $menu_id, $args = array() ) {
		$args = is_array( $args ) ? $args : array();
		$menu = ABMM_Data::instance()->get( $menu_id );
		if ( ! $menu ) {
			return '';
		}
		/**
		 * Filters a stored menu just before it is rendered on the site.
		 *
		 * Changes are not saved. Use it for conditional visibility or
		 * per-request variations: remove or adjust items, links or the CTA.
		 * Return an empty value to render nothing. The result is sanitized
		 * again, so only the stored menu format is supported.
		 *
		 * @since 1.1.0
		 *
		 * @param array  $menu    Stored menu.
		 * @param string $menu_id Menu ID.
		 * @param array  $args    Render arguments (shortcode, block or widget attributes).
		 */
		$filtered = apply_filters( 'abmm_menu_data', $menu, (string) $menu_id, $args );
		if ( empty( $filtered ) || ! is_array( $filtered ) ) {
			return '';
		}
		if ( $filtered !== $menu ) {
			$menu = ABMM_Data::instance()->sanitize_menu( $filtered );
		}
		$html = class_exists( 'ABMM_Classic' ) && ABMM_Classic::is_classic( $menu )
			? ABMM_Classic::instance()->render_menu( $menu, (string) $menu_id, $args )
			: $this->render_menu( $menu, $menu_id, $args );

		/**
		 * Filters the rendered menu HTML.
		 *
		 * Keep the classes and data attributes the front-end script relies on.
		 * Output is not escaped again: escape anything you add.
		 *
		 * @since 1.1.0
		 *
		 * @param string $html    Rendered markup.
		 * @param string $menu_id Menu ID.
		 * @param array  $menu    Menu that was rendered.
		 * @param array  $args    Render arguments.
		 */
		$this->rendered[ (string) $menu_id ] = (string) ( $menu['title'] ?? '' );
		return (string) apply_filters( 'abmm_menu_html', $html, (string) $menu_id, $menu, $args );
	}


	/**
	 * Render unsaved menu data for the editor's device preview.
	 *
	 * Uses the same markup as the live site, plus a data attribute on each link
	 * so a click in the preview can select the matching link in the editor.
	 * The site filters (abmm_menu_data, abmm_menu_html) are not applied: the
	 * editor shows the menu being edited, not one visitor's variation.
	 *
	 * @param array  $menu    Sanitized menu data.
	 * @param string $menu_id Menu ID.
	 * @return string HTML
	 */
	public function render_preview( $menu, $menu_id ) {
		$this->preview_mode = true;
		try {
			return $this->render_menu( $menu, $menu_id, array( 'presentation' => 'stacked' ) );
		} finally {
			$this->preview_mode = false;
		}
	}

	/**
	 * Render menu data.
	 *
	 * @param array  $menu    Menu data.
	 * @param string $menu_id Menu ID.
	 * @param array  $args    Optional args.
	 * @return string HTML
	 */
	private function render_menu( $menu, $menu_id, $args ) {
		$settings = wp_parse_args(
			$menu['settings'] ?? array(),
			ABMM_Data::default_settings()
		);

		// A context-aware placement always keeps the same shared menu. Only the
		// small, reusable product profile changes for the current request.
		$resolved_profile = function_exists( 'abmm_contextual_navigation_enabled' ) && abmm_contextual_navigation_enabled() && 'page' === ( $args['context'] ?? '' )
			? ABMM_Page_Context::instance()->resolve_profile()
			: array( 'profile' => null, 'source' => 'static', 'post_id' => 0 );
		$profile = $resolved_profile['profile'] ?? null;
		$requested_presentation = sanitize_key( (string) ( $args['presentation'] ?? '' ) );
		if ( '' === $requested_presentation ) {
			$requested_presentation = sanitize_key( (string) ( $settings['presentation'] ?? 'stacked' ) );
		}
		$post_id                = absint( $resolved_profile['post_id'] ?? 0 );
		$is_draft_review        = $post_id && ( 'draft' === get_post_status( $post_id ) || is_preview() );
		$presentation           = ( 'unified' === $requested_presentation && ! empty( $profile ) && $is_draft_review ) ? 'unified' : 'stacked';
		$is_unified             = 'unified' === $presentation;

		$this->enqueue_assets();

		$cta = $menu['cta'] ?? array();
		// In a unified review row, keep exactly one CTA. If the shared menu has
		// none, use the product profile CTA as the header action instead of
		// creating a second product rail action.
		if (
			$is_unified &&
			( empty( $cta['show'] ) || empty( $cta['label'] ) || empty( $cta['url'] ) ) &&
			! empty( $profile['cta']['show'] ) &&
			! empty( $profile['cta']['label'] ) &&
			! empty( $profile['cta']['url'] )
		) {
			$cta = $profile['cta'];
		}
		$brand = $menu['brand'] ?? array();
		$context = $menu['context'] ?? array();
		$utility_links = is_array( $menu['utility_links'] ?? null ) ? $menu['utility_links'] : array();
		// Product Branding injects product_text into a static shared menu before
		// this renderer runs. Treat that rendered identity like a resolved
		// product profile so mobile sizing and context suppression remain
		// consistent for shortcode/widget placements that do not pass context=page.
		$has_product_identity = $profile || ( ! empty( $brand['product_text'] ) && ! empty( $brand['show'] ) );
		$family = ABMM_Data::resolve_look( $settings, array( 'look' => $args['look'] ?? '', 'theme' => $args['theme'] ?? '', 'corners' => $args['corners'] ?? '', 'shadow' => $args['shadow'] ?? '' ) );
		if ( '' === $family['look'] ) {
			$brand['use_dark_logo'] = 'dark' === ( $settings['preset'] ?? '' );
		} else {
			$brand['use_dark_logo']  = 'dark' === $family['theme'];
			$brand['auto_dark_logo'] = 'auto' === $family['theme'];
			$this->enqueue_family_assets();
		}
		$nav_items = $menu['items'] ?? array();
		$unified_switcher_index = $is_unified ? $this->unified_switcher_index() : -1;
		$this->render_sequence++;
		$instance_id = 'abmm-' . sanitize_html_class( $menu_id ) . '-' . $this->render_sequence;

		$classes = array(
			'abmm-header',
			'abmm-presentation--' . $presentation,
			'abmm-layout--' . sanitize_html_class( $settings['layout'] ),
			// A family look supplies its own shadow, so the older shadow class is left off.
			'' === $family['look'] ? 'abmm-shadow--' . sanitize_html_class( $settings['shadow'] ) : 'abmm-shadow--look',
			'abmm-nav-align--' . sanitize_html_class( $settings['nav_align'] ),
			'abmm-cta--' . sanitize_html_class( $settings['cta_style'] ),
			'abmm-title--' . sanitize_html_class( $settings['panel_title_align'] ),
		);
		if ( '' === $family['look'] && in_array( $settings['preset'] ?? '', array( 'editorial', 'glass' ), true ) ) {
			// Shape and depth for the shared Ashbi looks; colors stay in the settings.
			$classes[] = 'abmm-look--' . $settings['preset'];
		}
		if ( ! empty( $settings['uppercase_cats'] ) ) {
			$classes[] = 'abmm-cats-upper';
		}
		if ( ! empty( $settings['mobile_enhancements'] ) ) {
			$classes[] = 'abmm-mobile-enhanced';
		}
		if ( empty( $settings['show_cat_desc'] ) ) {
			$classes[] = 'abmm-hide-cat-desc';
		}
		if ( ! empty( $settings['full_width'] ) ) {
			$classes[] = 'abmm-full-width';
		}
		if ( $has_product_identity ) {
			$classes[] = 'abmm-has-product-profile';
		}
		if ( ! empty( $settings['header_transparent'] ) ) {
			$classes[] = 'abmm-header--transparent';
		}
		/**
		 * Whether an open desktop panel dims the page behind it.
		 *
		 * The scrim is purely visual: clicks pass through it and close the panel
		 * like any other outside click. Return false to turn it off.
		 *
		 * @param bool   $show     Whether to show the scrim. Default true.
		 * @param string $menu_id  Menu ID.
		 * @param array  $settings Menu settings.
		 */
		if ( apply_filters( 'abmm_desktop_scrim', true, $menu_id, $settings ) ) {
			$classes[] = 'abmm-has-scrim';
		}
		$family_attrs = '';
		if ( '' !== $family['look'] ) {
			$classes[]    = 'abmmk-ui';
			$classes[]    = 'abmm-family';
			$family_attrs = sprintf( ' data-abmmk-look="%1$s" data-abmmk-theme="%2$s"', esc_attr( $family['look'] ), esc_attr( $family['theme'] ) );
			if ( '' !== $family['corners'] ) {
				$family_attrs .= sprintf( ' data-abmmk-corners="%s"', esc_attr( $family['corners'] ) );
			}
			if ( '' !== $family['shadow'] ) {
				$family_attrs .= sprintf( ' data-abmmk-shadow="%s"', esc_attr( $family['shadow'] ) );
			}
		}
		// A font for this placement only, on any style. The menu's own font is in ABMM_Style's CSS.
		$font = 'theme' === ( $args['font'] ?? '' ) ? 'inherit' : abmmk_kit_sanitize_font( $args['font'] ?? '' );
		if ( '' !== $font ) {
			$family_attrs .= sprintf( ' data-abmm-font="%s"', esc_attr( $font ) );
		}

		ob_start();
		?>
		<div class="<?php echo esc_attr( implode( ' ', $classes ) ); ?>" id="<?php echo esc_attr( $instance_id ); ?>"<?php echo $family_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?> style="<?php echo esc_attr( '' === $family['look'] ? $this->css_vars( $settings ) : $this->family_css_vars( $settings, $family ) ); ?>" data-abmm-id="<?php echo esc_attr( $menu_id ); ?>" data-abmm-instance="<?php echo esc_attr( $instance_id ); ?>" data-abmm-presentation="<?php echo esc_attr( $presentation ); ?>" data-abmm-desktop-open="<?php echo esc_attr( 'click' === ( $settings['desktop_interaction'] ?? '' ) ? 'click' : 'hover' ); ?>" data-abmm-back-label="<?php echo esc_attr_x( 'Back', 'mobile menu button', 'ashbi-mega-menu' ); ?>">
			<?php echo $this->render_utility_links( $utility_links ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<nav class="abmm-nav" aria-label="<?php echo esc_attr( $menu['title'] ); ?>">
				<div class="abmm-nav__bar">
					<?php echo empty( $args['slot'] ) ? $this->render_brand( $brand, 'bar' ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- In the theme's main menu spot the theme's logo is beside it. ?>
					<?php echo $this->render_product_context( $has_product_identity ? array() : $context, 'bar' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<?php if ( ! empty( $cta['show'] ) && ! empty( $cta['label'] ) ) : ?>
						<a <?php echo $this->link_attrs( $cta, 'abmm-nav__cta abmm-nav__cta--bar' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> href="<?php echo esc_url( $cta['url'] ?: '#' ); ?>">
							<?php echo esc_html( $cta['label'] ); ?>
						</a>
					<?php endif; ?>

					<?php // The toggle sits at the far right, after the CTA, and turns into the close button in place. ?>
					<button type="button" class="abmm-nav__toggle" aria-expanded="false" aria-controls="<?php echo esc_attr( $instance_id ); ?>-drawer" aria-label="<?php esc_attr_e( 'Open menu', 'ashbi-mega-menu' ); ?>">
						<span class="abmm-nav__toggle-box" aria-hidden="true">
							<span class="abmm-nav__toggle-bar"></span>
						</span>
					</button>
				</div>

				<div class="abmm-nav__drawer" id="<?php echo esc_attr( $instance_id ); ?>-drawer">
					<div class="abmm-nav__drawer-head">
						<span class="abmm-nav__drawer-title"><?php esc_html_e( 'Menu', 'ashbi-mega-menu' ); ?></span>
						<button type="button" class="abmm-nav__drawer-close" data-abmm-drawer-close aria-label="<?php esc_attr_e( 'Close menu', 'ashbi-mega-menu' ); ?>">
							<span aria-hidden="true">&times;</span>
						</button>
					</div>
					<div class="abmm-nav__inner">
						<?php echo $this->render_brand( $brand, 'drawer' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<?php echo $this->render_product_context( $has_product_identity ? array() : $context, 'drawer' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<?php echo $this->render_product_navigation( $profile, 'drawer', $cta, $brand ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<ul class="abmm-nav__list">
							<?php foreach ( $nav_items as $item_index => $item ) : ?>
								<?php $unified_role = $is_unified ? ( $item_index === $unified_switcher_index ? 'switcher' : 'secondary' ) : ''; ?>
								<?php echo $this->render_nav_item( $item, $settings, $instance_id, $item_index, $unified_role ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
							<?php endforeach; ?>
						</ul>

						<?php if ( $is_unified ) : ?>
							<?php echo $this->render_product_navigation( $profile, 'unified', array(), $brand ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<?php endif; ?>

						<?php if ( ! empty( $cta['show'] ) && ! empty( $cta['label'] ) ) : ?>
							<?php // On phones this block sticks to the bottom of the drawer; on desktop it is just the bar's CTA. ?>
							<div class="abmm-nav__drawer-foot">
								<a <?php echo $this->link_attrs( $cta, 'abmm-nav__cta abmm-nav__cta--drawer' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> href="<?php echo esc_url( $cta['url'] ?: '#' ); ?>">
									<?php echo esc_html( $cta['label'] ); ?>
								</a>
							</div>
						<?php endif; ?>
					</div>
				</div>

				<div class="abmm-nav__backdrop" data-abmm-backdrop hidden></div>
			</nav>
			<?php if ( ! $is_unified ) : ?>
				<?php echo $this->render_product_navigation( $profile, 'rail', $cta, $brand ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php endif; ?>
		</div>
		<?php
		return $this->add_new_tab_notes( ob_get_clean() );
	}

	/**
	 * Tell screen reader users which links open a new tab.
	 *
	 * @param string $html Rendered menu.
	 * @return string
	 */
	private function add_new_tab_notes( $html ) {
		if ( false === strpos( $html, 'target="_blank"' ) ) {
			return $html;
		}
		$note   = '<span class="screen-reader-text abmm-new-tab-note"> ' . esc_html__( '(opens in a new tab)', 'ashbi-mega-menu' ) . '</span>';
		$marked = preg_replace_callback(
			'~<a\b[^>]*\btarget="_blank"[^>]*>.*?</a>~s',
			static function ( $link ) use ( $note ) {
				return substr( $link[0], 0, -4 ) . $note . '</a>';
			},
			$html
		);
		return null === $marked ? $html : $marked;
	}

	/**
	 * Render the optional site identity. Disabled menus retain their existing output.
	 *
	 * @param array  $brand    Brand data.
	 * @param string $location bar or drawer.
	 * @return string
	 */
	private function render_brand( $brand, $location ) {
		if ( ! empty( $brand['product_text'] ) && ! empty( $brand['show'] ) ) {
			$product_text = $brand['product_text'];
			$product_url  = $brand['product_url'] ?? '';
			$product_wordmark_url = ! empty( $brand['use_dark_logo'] ) && ! empty( $brand['product_wordmark_dark_url'] )
				? $brand['product_wordmark_dark_url']
				: ( $brand['product_wordmark_url'] ?? '' );
			$product_wordmark_height = min( 80, max( 16, absint( $brand['product_wordmark_height'] ?? $brand['logo_height'] ?? 40 ) ) );
			unset( $brand['product_text'], $brand['product_url'], $brand['product_wordmark_url'], $brand['product_wordmark_dark_url'], $brand['product_wordmark_height'] );
			$corporate = $this->render_brand( $brand, $location );
			if ( '' === $corporate ) {
				return '';
			}
			$product_content = esc_html( $product_text );
			$product_class = 'abmm-nav__product-name';
			if ( '' !== $product_wordmark_url ) {
				$product_class .= ' abmm-nav__product-name--wordmark';
				$product_content = sprintf(
					'<img class="abmm-nav__product-wordmark" src="%1$s" alt="%2$s" style="--abmm-product-wordmark-height:%3$dpx" />',
					esc_url( $product_wordmark_url ),
					esc_attr( $product_text ),
					$product_wordmark_height
				);
			}
			$product = '<span class="' . esc_attr( $product_class ) . '">' . $product_content . '</span>';
			if ( '' !== $product_url ) {
				$product = '<a class="' . esc_attr( $product_class ) . '" href="' . esc_url( $product_url ) . '">' . $product_content . '</a>';
			}
			return '<div class="abmm-nav__identity abmm-nav__identity--' . esc_attr( $location ) . '">' . $corporate . $product . '</div>';
		}
		if ( empty( $brand['show'] ) || ( empty( $brand['logo_url'] ) && empty( $brand['logo_dark_url'] ) && empty( $brand['title'] ) ) ) {
			return '';
		}

		$content = '';
		if ( ! empty( $brand['auto_dark_logo'] ) && ! empty( $brand['logo_url'] ) && ! empty( $brand['logo_dark_url'] ) ) {
			// Theme "auto": one brand link holding both logos; CSS shows the one
			// for the visitor's colour scheme.
			$light                   = $brand;
			$light['auto_dark_logo'] = false;
			$light['logo_dark_url']  = '';
			$dark_url                = esc_url( $brand['logo_dark_url'] );
			return (string) preg_replace_callback(
				'/<img class="abmm-nav__brand-logo" ([^>]*)\/>/',
				static function ( $match ) use ( $dark_url ) {
					$dark = preg_replace( '/src="[^"]*"/', 'src="' . $dark_url . '"', $match[1], 1 );
					return '<img class="abmm-nav__brand-logo abmm-logo--light" ' . $match[1] . '/><img class="abmm-nav__brand-logo abmm-logo--dark" ' . $dark . '/>';
				},
				$this->render_brand( $light, $location ),
				1
			);
		}
		$logo_url = ! empty( $brand['use_dark_logo'] ) && ! empty( $brand['logo_dark_url'] )
			? $brand['logo_dark_url']
			: ( $brand['logo_url'] ?? '' );
		if ( ! empty( $logo_url ) ) {
			$alt = '' !== ( $brand['alt'] ?? '' ) ? $brand['alt'] : ( $brand['title'] ?? '' );
			// A linked logo is the link's only content, so it always needs a name.
			if ( '' === $alt && ! empty( $brand['url'] ) ) {
				$alt = (string) get_bloginfo( 'name' );
			}
			$content .= sprintf(
				'<img class="abmm-nav__brand-logo" src="%1$s" alt="%2$s" style="--abmm-brand-logo-height:%3$dpx" />',
				esc_url( $logo_url ),
				esc_attr( $alt ),
				min( 80, max( 16, absint( $brand['logo_height'] ?? 40 ) ) )
			);
			if ( empty( $brand['title'] ) && '' !== $alt ) {
				$content .= '<span class="abmm-nav__brand-fallback" aria-hidden="true">' . esc_html( $alt ) . '</span>';
			}
		}
		if ( ! empty( $brand['title'] ) ) {
			$content .= '<span class="abmm-nav__brand-title">' . esc_html( $brand['title'] ) . '</span>';
		}

		$class = 'abmm-nav__brand abmm-nav__brand--' . sanitize_html_class( $location );
		if ( ! empty( $brand['url'] ) ) {
			return sprintf(
				'<a %1$s href="%2$s">%3$s</a>',
				$this->link_attrs( $brand, $class ),
				esc_url( $brand['url'] ),
				$content
			);
		}

		return '<span class="' . esc_attr( $class ) . '">' . $content . '</span>';
	}

	/**
	 * Render optional profile-scoped corporate links above the desktop header.
	 *
	 * @param array $links Utility links.
	 * @return string
	 */
	private function render_utility_links( $links ) {
		$items = array();
		foreach ( $links as $link ) {
			$label = is_array( $link ) ? sanitize_text_field( $link['label'] ?? '' ) : '';
			$url   = is_array( $link ) ? esc_url( $link['url'] ?? '' ) : '';
			if ( '' !== $label && '' !== $url ) {
				$items[] = '<a href="' . $url . '">' . esc_html( $label ) . '</a>';
			}
		}
		if ( empty( $items ) ) {
			return '';
		}
		return '<nav class="abmm-nav__utility" aria-label="' . esc_attr( __( 'Corporate links', 'ashbi-mega-menu' ) ) . '"><div class="abmm-nav__utility-inner">' . implode( '<span aria-hidden="true">|</span>', $items ) . '</div></nav>';
	}

	/**
	 * Render the optional current-product label beside the shared brand.
	 *
	 * @param array  $context  Product context data.
	 * @param string $location bar or drawer.
	 * @return string
	 */
	private function render_product_context( $context, $location ) {
		if ( empty( $context['show'] ) || empty( $context['label'] ) ) {
			return '';
		}

		$class   = 'abmm-nav__context abmm-nav__context--' . sanitize_html_class( $location );
		$content = '<span class="screen-reader-text">' . esc_html__( 'Current product: ', 'ashbi-mega-menu' ) . '</span><span class="abmm-nav__context-label">' . esc_html( $context['label'] ) . '</span>';
		if ( ! empty( $context['url'] ) ) {
			return sprintf(
				'<a %1$s href="%2$s">%3$s</a>',
				$this->link_attrs( $context, $class ),
				esc_url( $context['url'] ),
				$content
			);
		}

		return '<span class="' . esc_attr( $class ) . '">' . $content . '</span>';
	}

	/**
	 * Render product-local wayfinding separately from the shared site header.
	 * The rail deliberately contains no second logo or corporate links.
	 *
	 * @param array|null $profile Product profile.
	 * @param string     $location rail, drawer, or unified.
	 * @param array      $shared_cta Shared header CTA.
	 * @param array      $brand      Resolved shared/product brand data.
	 * @return string
	 */
	private function render_product_navigation( $profile, $location, $shared_cta = array(), $brand = array() ) {
		if ( empty( $profile ) || empty( $profile['label'] ) ) {
			return '';
		}

		$is_drawer = 'drawer' === $location;
		$is_unified = 'unified' === $location;
		if ( $is_unified && empty( $profile['links'] ) ) {
			return '';
		}
		$rail_style = in_array( $profile['rail_style'] ?? '', array( 'underline', 'pills' ), true ) ? $profile['rail_style'] : 'underline';
		$class     = ( $is_drawer ? 'abmm-product-nav abmm-product-nav--drawer' : ( $is_unified ? 'abmm-product-nav abmm-product-nav--unified' : 'abmm-product-nav abmm-product-nav--rail' ) ) . ' abmm-product-nav--' . $rail_style;
		$label     = sprintf(
/* translators: %s: Product name. */
__( '%s navigation', 'ashbi-mega-menu' ), $profile['label'] );
		$show_cta  = ! $is_unified && $this->should_render_product_cta( $profile, $shared_cta );
		ob_start();
		?>
		<nav class="<?php echo esc_attr( $class ); ?>" aria-label="<?php echo esc_attr( $label ); ?>">
			<div class="abmm-product-nav__inner">
				<?php if ( ! $is_unified ) : ?>
					<?php
					$identity = '<span class="screen-reader-text">' . esc_html__( 'Current product: ', 'ashbi-mega-menu' ) . '</span>' . esc_html( $profile['label'] );
					if ( 'rail' === $location ) {
						$product_wordmark_url = ! empty( $brand['use_dark_logo'] ) && ! empty( $brand['product_wordmark_dark_url'] )
							? $brand['product_wordmark_dark_url']
							: ( $brand['product_wordmark_url'] ?? '' );
						if ( '' !== $product_wordmark_url ) {
							$product_wordmark_height = min( 80, max( 16, absint( $brand['product_wordmark_height'] ?? $brand['logo_height'] ?? 40 ) ) );
							$identity = sprintf(
								'<span class="screen-reader-text">%1$s</span><img class="abmm-product-nav__wordmark" src="%2$s" alt="%3$s" style="--abmm-product-wordmark-height:%4$dpx" />',
								esc_html__( 'Current product: ', 'ashbi-mega-menu' ),
								esc_url( $product_wordmark_url ),
								esc_attr( $profile['label'] ),
								$product_wordmark_height
							);
						}
					}
					?>
					<?php if ( ! empty( $profile['url'] ) ) : ?>
						<a class="abmm-product-nav__identity" href="<?php echo esc_url( $profile['url'] ); ?>"<?php echo $this->is_current_url( $profile['url'] ) ? ' aria-current="page"' : ''; ?>><?php echo $identity; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></a>
					<?php else : ?>
						<span class="abmm-product-nav__identity"><?php echo $identity; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
					<?php endif; ?>
				<?php endif; ?>
				<?php if ( ! empty( $profile['links'] ) ) : ?>
					<ul class="abmm-product-nav__list">
						<?php foreach ( $profile['links'] as $link ) : ?>
							<li><a class="abmm-product-nav__link<?php echo $this->is_current_url( $link['url'] ?? '' ) ? ' is-current' : ''; ?>" href="<?php echo esc_url( $link['url'] ?? '' ); ?>"<?php echo $this->is_current_url( $link['url'] ?? '' ) ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $link['label'] ?? '' ); ?></a></li>
						<?php endforeach; ?>
					</ul>
				<?php endif; ?>
				<?php if ( $show_cta ) : ?>
					<a class="abmm-product-nav__cta" href="<?php echo esc_url( $profile['cta']['url'] ); ?>"><?php echo esc_html( $profile['cta']['label'] ); ?></a>
				<?php endif; ?>
			</div>
		</nav>
		<?php
		return ob_get_clean();
	}

	/**
	 * A product rail should not repeat the global conversion action. Editors can
	 * still intentionally use a local CTA when it represents a different task.
	 *
	 * @param array $profile Product profile.
	 * @param array $shared_cta Shared header CTA.
	 * @return bool
	 */
	private function should_render_product_cta( $profile, $shared_cta ) {
		$product_cta = $profile['cta'] ?? array();
		if ( empty( $product_cta['show'] ) || empty( $product_cta['label'] ) || empty( $product_cta['url'] ) ) {
			return false;
		}

		if ( empty( $shared_cta['show'] ) || empty( $shared_cta['label'] ) || empty( $shared_cta['url'] ) ) {
			return true;
		}

		return strtolower( trim( (string) $product_cta['label'] ) ) !== strtolower( trim( (string) $shared_cta['label'] ) )
			|| rtrim( (string) $product_cta['url'], '/' ) !== rtrim( (string) $shared_cta['url'], '/' );
	}

	/**
	 * Build safe attributes shared by every rendered link.
	 *
	 * @param array  $link       Link record.
	 * @param string $base_class Required component classes.
	 * @return string
	 */
	private function link_attrs( $link, $base_class ) {
		$is_current = $this->is_current_url( $link['url'] ?? '' );
		$classes = trim( $base_class . ' ' . ( $link['class'] ?? '' ) . ( $is_current ? ' is-current' : '' ) );
		$attrs   = 'class="' . esc_attr( $classes ) . '"';
		if ( '_blank' === ( $link['target'] ?? '' ) ) {
			$attrs .= ' target="_blank"';
		}
		if ( ! empty( $link['rel'] ) ) {
			$attrs .= ' rel="' . esc_attr( $link['rel'] ) . '"';
		}
		if ( $is_current ) {
			$attrs .= ' aria-current="page"';
		}
		return $attrs;
	}

	/**
	 * Determine whether an internal menu URL represents the current request.
	 *
	 * @param string $url Candidate URL.
	 * @return bool
	 */
	private function is_current_url( $url ) {
		$url = trim( (string) $url );
		if ( '' === $url || '#' === $url || 0 === strpos( $url, '#' ) ) {
			return false;
		}

		$home = wp_parse_url( home_url( '/' ) );
		$target = wp_parse_url( $url );
		if ( false === $target ) {
			return false;
		}
		if ( ! empty( $target['host'] ) && strtolower( $target['host'] ) !== strtolower( $home['host'] ?? '' ) ) {
			return false;
		}

		$request_uri = isset( $_SERVER['REQUEST_URI'] ) ? esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '/';
		$current = wp_parse_url( home_url( $request_uri ) );
		$target_path = '/' . trim( $target['path'] ?? '/', '/' );
		$current_path = '/' . trim( $current['path'] ?? '/', '/' );
		if ( $target_path !== $current_path ) {
			return false;
		}

		parse_str( $target['query'] ?? '', $target_query );
		parse_str( $current['query'] ?? '', $current_query );
		if ( empty( $target_query ) ) {
			// With plain permalinks every page lives at "/?page_id=…", so a bare
			// home link only matches when the request names no other content.
			$routing = array( 'p', 'page_id', 'pagename', 'name', 'cat', 'tag', 'tag_id', 'category_name', 'author', 'author_name', 'post_type', 'attachment_id', 's', 'm', 'year', 'monthnum', 'day' );
			return ! array_intersect_key( $current_query, array_flip( $routing ) );
		}
		ksort( $target_query );
		ksort( $current_query );
		return $target_query === $current_query;
	}

	/**
	 * Check whether a mega item contains the current destination.
	 *
	 * @param array $item Item data.
	 * @return bool
	 */
	private function item_has_current_descendant( $item ) {
		foreach ( $item['links'] ?? array() as $link ) {
			if ( $this->is_current_url( $link['url'] ?? '' ) ) {
				return true;
			}
		}
		foreach ( $item['categories'] ?? array() as $category ) {
			if ( $this->category_has_current_descendant( $category ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Check whether a category contains the current destination.
	 *
	 * @param array $category Category data.
	 * @return bool
	 */
	private function category_has_current_descendant( $category ) {
		if ( $this->is_current_url( $category['panel_url'] ?? '' ) ) {
			return true;
		}
		foreach ( $this->category_groups( $category ) as $group ) {
			if ( $this->is_current_url( $group['url'] ?? '' ) ) {
				return true;
			}
			foreach ( $group['links'] ?? array() as $link ) {
				if ( $this->is_current_url( $link['url'] ?? '' ) ) {
					return true;
				}
			}
		}
		return false;
	}

	/**
	 * Build CSS custom properties string.
	 *
	 * @param array $settings Settings.
	 * @return string
	 */
	private function css_vars( $settings ) {
		$s = wp_parse_args( $settings, ABMM_Data::default_settings() );
		return sprintf(
			'--abmm-sidebar-bg:%1$s;--abmm-active-bg:%2$s;--abmm-panel-bg:%3$s;--abmm-header-bg:%4$s;--abmm-accent:%5$s;--abmm-text:%6$s;--abmm-nav-link:%7$s;--abmm-nav-hover:%8$s;--abmm-muted:%9$s;--abmm-border:%10$s;--abmm-cta-text:%11$s;--abmm-grid-cols:%12$d;--abmm-panel-width:%13$dpx;--abmm-sidebar-width:%14$dpx;--abmm-radius:%15$dpx;--abmm-icon-default:%16$s;--abmm-icon-default-hover:%17$s;--abmm-icon-default-active:%18$s;--abmm-icon-default-size:%19$dpx;--abmm-icon-default-background:%20$s;--abmm-icon-default-border:%21$s;--abmm-icon-default-radius:%22$dpx;--abmm-z-index:%23$d;',
			$s['sidebar_bg'],
			$s['active_bg'],
			$s['panel_bg'],
			$s['header_bg'],
			$s['accent'],
			$s['text_color'],
			$s['nav_link_color'] ?? $s['text_color'],
			$s['nav_hover_color'] ?? $s['accent'],
			$s['muted_color'],
			$s['border_color'],
			$s['cta_text'],
			(int) $s['grid_columns'],
			(int) $s['panel_width'],
			(int) $s['sidebar_width'],
			(int) $s['border_radius'],
			! empty( $s['icon_inherit_text'] ) ? 'currentColor' : $s['icon_color'],
			$s['icon_hover_color'],
			$s['icon_active_color'],
			(int) $s['icon_size'],
			$s['icon_background'] ?: 'transparent',
			$s['icon_border_color'] ?: 'transparent',
			(int) $s['icon_radius'],
			(int) $s['header_z_index']
		);
	}

	/**
	 * CSS custom properties for a menu in a family look: layout only, the accent,
	 * and the colours the owner changed on that look. The look and theme
	 * (assets/css/looks.css) supply every other colour, the radius and the shadow.
	 *
	 * @param array $settings Settings.
	 * @param array $family   Resolved look (ABMM_Data::resolve_look()).
	 * @return string
	 */
	private function family_css_vars( $settings, $family ) {
		$s    = wp_parse_args( $settings, ABMM_Data::default_settings() );
		$vars = sprintf(
			'--abmm-accent:%1$s;--abmm-accent-ink:%2$s;--abmm-accent-text:%9$s;--abmm-accent-text-dark:%10$s;--abmm-grid-cols:%3$d;--abmm-panel-width:%4$dpx;--abmm-sidebar-width:%5$dpx;--abmm-icon-default-size:%6$dpx;--abmm-icon-default-radius:%7$dpx;--abmm-z-index:%8$d;',
			$family['accent'],
			self::accent_ink( $family['accent'] ),
			(int) $s['grid_columns'],
			(int) $s['panel_width'],
			(int) $s['sidebar_width'],
			(int) $s['icon_size'],
			(int) $s['icon_radius'],
			(int) $s['header_z_index'],
			// Measured on the darkest light surface and the lightest dark one.
			self::accent_text( $family['accent'], '#f0f3ff' ),
			self::accent_text( $family['accent'], '#2a2a32' )
		);
		$map = array(
			'sidebar_bg'        => '--abmm-sidebar-bg',
			'active_bg'         => '--abmm-active-bg',
			'panel_bg'          => '--abmm-panel-bg',
			'header_bg'         => '--abmm-header-bg',
			'text_color'        => '--abmm-text',
			'nav_link_color'    => '--abmm-nav-link',
			'nav_hover_color'   => '--abmm-nav-hover',
			'muted_color'       => '--abmm-muted',
			'border_color'      => '--abmm-border',
			'cta_text'          => '--abmm-cta-text',
			'icon_color'        => '--abmm-icon-default',
			'icon_hover_color'  => '--abmm-icon-default-hover',
			'icon_active_color' => '--abmm-icon-default-active',
			'icon_background'   => '--abmm-icon-default-background',
			'icon_border_color' => '--abmm-icon-default-border',
		);
		$colors = is_array( $s['look_colors'] ?? null ) ? $s['look_colors'] : array();
		foreach ( $map as $key => $variable ) {
			if ( 'icon_color' === $key && ! empty( $s['icon_inherit_text'] ) ) {
				continue;
			}
			$color = isset( $colors[ $key ] ) && is_scalar( $colors[ $key ] ) ? sanitize_hex_color( (string) $colors[ $key ] ) : null;
			if ( $color ) {
				$vars .= $variable . ':' . $color . ';';
			}
		}
		return $vars;
	}

	/**
	 * Black or white, whichever reads better on the accent (WCAG contrast).
	 *
	 * @param string $hex Accent colour.
	 * @return string
	 */
	/**
	 * The accent as text on a surface: the accent itself when it reads (4.5:1),
	 * otherwise darkened (light surface) or lightened (dark surface) until it does.
	 *
	 * @param string $hex        Accent.
	 * @param string $background Surface colour.
	 * @return string
	 */
	public static function accent_text( $hex, $background ) {
		$rgb = self::hex_rgb( $hex );
		$bg  = self::hex_rgb( $background );
		if ( ! $rgb || ! $bg ) {
			return '#2457ff';
		}
		// Towards black on a light surface, towards white on a dark one.
		$target = self::luminance( $bg ) > 0.18 ? array( 0, 0, 0 ) : array( 255, 255, 255 );
		for ( $step = 0; $step <= 50; $step++ ) {
			$mix = array();
			foreach ( $rgb as $i => $channel ) {
				$mix[ $i ] = (int) round( $channel + ( $target[ $i ] - $channel ) * $step / 50 );
			}
			$lighter = max( self::luminance( $mix ), self::luminance( $bg ) );
			$darker  = min( self::luminance( $mix ), self::luminance( $bg ) );
			if ( ( $lighter + 0.05 ) / ( $darker + 0.05 ) >= 4.5 ) {
				break;
			}
		}
		return sprintf( '#%02x%02x%02x', $mix[0], $mix[1], $mix[2] );
	}

	/**
	 * Channels of a #rgb or #rrggbb colour, or null.
	 *
	 * @param string $hex Colour.
	 * @return int[]|null
	 */
	private static function hex_rgb( $hex ) {
		$hex = ltrim( (string) $hex, '#' );
		if ( 3 === strlen( $hex ) ) {
			$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
		}
		if ( ! preg_match( '/^[0-9a-fA-F]{6}$/', $hex ) ) {
			return null;
		}
		return array( hexdec( substr( $hex, 0, 2 ) ), hexdec( substr( $hex, 2, 2 ) ), hexdec( substr( $hex, 4, 2 ) ) );
	}

	/**
	 * WCAG relative luminance of RGB channels.
	 *
	 * @param int[] $rgb Channels.
	 * @return float
	 */
	private static function luminance( $rgb ) {
		$luminance = 0;
		foreach ( array( 0.2126, 0.7152, 0.0722 ) as $index => $weight ) {
			$channel    = $rgb[ $index ] / 255;
			$channel    = $channel <= 0.03928 ? $channel / 12.92 : ( ( $channel + 0.055 ) / 1.055 ) ** 2.4;
			$luminance += $weight * $channel;
		}
		return $luminance;
	}

	public static function accent_ink( $hex ) {
		$hex = ltrim( (string) $hex, '#' );
		if ( 3 === strlen( $hex ) ) {
			$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
		}
		if ( ! preg_match( '/^[0-9a-fA-F]{6}$/', $hex ) ) {
			return '#ffffff';
		}
		$luminance = 0;
		foreach ( array( 0.2126, 0.7152, 0.0722 ) as $index => $weight ) {
			$channel    = hexdec( substr( $hex, $index * 2, 2 ) ) / 255;
			$channel    = $channel <= 0.03928 ? $channel / 12.92 : ( ( $channel + 0.055 ) / 1.055 ) ** 2.4;
			$luminance += $weight * $channel;
		}
		// Contrast with black is (L + 0.05) / 0.05; with white 1.05 / (L + 0.05).
		return ( $luminance + 0.05 ) / 0.05 > 1.05 / ( $luminance + 0.05 ) ? '#000000' : '#ffffff';
	}

	/**
	 * Build optional section-level CSS variables.
	 *
	 * @param array $style Section style data.
	 * @return string
	 */
	private function icon_override_vars( $style ) {
		$style = is_array( $style ) ? $style : array();
		$vars = array();
		$map  = array(
			'icon_color'        => '--abmm-icon-color',
			'icon_hover_color'  => '--abmm-icon-hover',
			'icon_active_color' => '--abmm-icon-active',
			'icon_background'   => '--abmm-icon-background',
			'icon_border_color' => '--abmm-icon-border',
		);
		foreach ( $map as $field => $variable ) {
			$value = is_scalar( $style[ $field ] ?? null ) ? sanitize_hex_color( (string) $style[ $field ] ) : null;
			if ( $value ) {
				$vars[] = $variable . ':' . $value;
			}
		}
		$size = absint( $style['icon_size'] ?? 0 );
		if ( $size ) {
			$vars[] = '--abmm-icon-size:' . min( 64, max( 12, $size ) ) . 'px';
		}
		if ( isset( $style['icon_radius'] ) && is_scalar( $style['icon_radius'] ) && '' !== $style['icon_radius'] ) {
			$vars[] = '--abmm-icon-radius:' . min( 24, max( 0, absint( $style['icon_radius'] ) ) ) . 'px';
		}
		return $vars ? implode( ';', $vars ) . ';' : '';
	}

	/**
	 * Render one top-level nav item (link or mega).
	 *
	 * @param array $item     Item data.
	 * @param array $settings Menu settings.
	 * @param string $instance_id Unique render-instance prefix.
	 * @param int    $item_index  Item position within this instance.
	 * @param string $unified_role Optional switcher or secondary role in draft unified mode.
	 * @return string
	 */
	private function render_nav_item( $item, $settings, $instance_id, $item_index, $unified_role = '' ) {
		$is_mega             = ( 'mega' === ( $item['type'] ?? '' ) );
		$is_compact_mega     = $is_mega && $this->is_compact_mega_item( $item );
		$is_current          = $this->is_current_url( $item['url'] ?? '' );
		$has_current         = $is_mega && $this->item_has_current_descendant( $item );
		$display_label       = 'switcher' === $unified_role ? __( 'Products', 'ashbi-mega-menu' ) : ( $item['label'] ?? '' );
		$classes             = 'abmm-nav__item' . ( $is_mega ? ' abmm-nav__item--mega' : '' ) . ( $is_compact_mega ? ' abmm-nav__item--compact-mega' : '' ) . ( $is_current ? ' is-current' : '' ) . ( $has_current ? ' is-current-ancestor' : '' );
		if ( in_array( $unified_role, array( 'switcher', 'secondary' ), true ) ) {
			$classes .= ' abmm-nav__item--unified-' . $unified_role;
		}
		$item_id = sanitize_html_class( $item['id'] ?? uniqid( 'i' ) );
		$uid     = $instance_id . '-item-' . absint( $item_index ) . '-' . $item_id;

		ob_start();
		?>
		<li class="<?php echo esc_attr( $classes ); ?>" data-abmm-item-id="<?php echo esc_attr( $item_id ); ?>">
			<?php if ( $is_mega ) : ?>
				<button
					type="button"
					class="abmm-nav__link abmm-nav__link--toggle"
					aria-expanded="false"
					aria-controls="<?php echo esc_attr( $uid ); ?>-panel"
					data-abmm-mega-trigger
				>
					<?php echo esc_html( $display_label ); ?>
					<svg class="abmm-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
				</button>
				<?php if ( '' !== ( $item['url'] ?? '' ) && '#' !== ( $item['url'] ?? '' ) ) : ?>
					<?php // The button does nothing without scripts; an item with its own page stays a real link. ?>
					<noscript><a <?php echo $this->link_attrs( $item, 'abmm-nav__link' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> href="<?php echo esc_url( $item['url'] ); ?>"><?php echo esc_html( $display_label ); ?></a></noscript>
				<?php endif; ?>
				<?php echo $this->render_mega_panel( $item, $settings, $uid ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php else : ?>
				<a <?php echo $this->link_attrs( $item, 'abmm-nav__link' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> href="<?php echo esc_url( $item['url'] ?: '#' ); ?>">
					<?php echo esc_html( $display_label ); ?>
				</a>
			<?php endif; ?>
		</li>
		<?php
		return ob_get_clean();
	}

	/**
	 * Contextual layouts do not infer behavior from a user-visible label.
	 *
	 * @return int Item index, or -1 when no mega item exists.
	 */
	private function unified_switcher_index() {
		return -1;
	}

	/**
	 * Whether a Platforms item is actually a compact one-column dropdown.
	 *
	 * @param array $item Menu item data.
	 * @return bool
	 */
	private function is_compact_mega_item( $item ) {
		if ( 'features' === ( $item['mega_style'] ?? 'platforms' ) ) {
			return 1 === min( 4, max( 1, absint( $item['columns'] ?? 2 ) ) );
		}

		if ( empty( $item['hide_category_bar'] ) ) {
			return false;
		}

		$categories = $item['categories'] ?? array();
		if ( 1 !== count( $categories ) ) {
			return false;
		}

		return 1 >= count( $this->category_groups( $categories[0] ) );
	}

	/**
	 * Render mega dropdown panel (sidebar + grid).
	 *
	 * @param array $item     Mega item.
	 * @param array $settings Settings.
	 * @param string $uid      Unique item prefix.
	 * @return string
	 */
	private function render_mega_panel( $item, $settings, $uid ) {
		$style = $item['mega_style'] ?? 'platforms';
		if ( 'features' === $style ) {
			return $this->render_features_panel( $item, $settings, $uid );
		}
		return $this->render_platforms_panel( $item, $settings, $uid );
	}

	/**
	 * Platforms mega: left sidebar categories + right feature grid.
	 *
	 * @param array $item     Mega item.
	 * @param array $settings Settings.
	 * @param string $uid      Unique item prefix.
	 * @return string
	 */
	private function render_platforms_panel( $item, $settings, $uid ) {
		$categories      = $item['categories'] ?? array();
		$icons           = ABMM_Icons::instance();
		$columns_only    = ! empty( $item['hide_category_bar'] ) && 1 === count( $categories );
		$columns_compact = $this->is_compact_mega_item( $item );
		// One category needs no category rail: its columns use the full width.
		$single_category = 1 === count( $categories );
		$featured        = $this->render_featured_card( $item );
		// Several categories collapse to an accordion on phones; the first starts open.
		$collapsible     = count( $categories ) > 1 && ! $columns_only;

		ob_start();
		?>
		<div class="abmm-mega abmm-mega--platforms<?php echo $columns_only ? ' abmm-mega--columns-only' : ''; ?><?php echo $columns_compact ? ' abmm-mega--columns-compact' : ''; ?><?php echo $single_category ? ' abmm-mega--single' : ''; ?><?php echo '' !== $featured ? ' abmm-mega--has-featured' : ''; ?>" id="<?php echo esc_attr( $uid ); ?>-panel" hidden data-abmm-mega-panel data-abmm-style="platforms">
			<div class="abmm-mega__inner">
				<?php if ( ! empty( $categories ) ) : ?>
					<div class="abmm-mega__accordion" style="--abmm-section-count: <?php echo (int) max( 1, count( $categories ) ); ?>">
						<?php foreach ( $categories as $index => $cat ) : ?>
							<?php
							$cat_id = sanitize_html_class( $cat['id'] ?? 'cat' . $index );
							$cat_uid = $uid . '-cat-' . absint( $index ) . '-' . $cat_id;
							$active = 0 === $index;
							$has_current = $this->category_has_current_descendant( $cat );
							?>
							<section class="abmm-mega__section<?php echo $active ? ' is-open' : ''; ?><?php echo $collapsible ? ' abmm-mega__section--collapsible' : ''; ?><?php echo $has_current ? ' is-current-ancestor' : ''; ?>" data-abmm-section="<?php echo esc_attr( $cat_id ); ?>" style="<?php echo esc_attr( $this->icon_override_vars( $cat ) ); ?>">
								<button
									type="button"
									class="abmm-mega__cat<?php echo $active ? ' is-active' : ''; ?>"
									id="<?php echo esc_attr( $cat_uid ); ?>-trigger"
									aria-expanded="<?php echo $active ? 'true' : 'false'; ?>"
									aria-controls="<?php echo esc_attr( $cat_uid ); ?>-panel"
									data-abmm-cat="<?php echo esc_attr( $cat_id ); ?>"
								>
									<span class="abmm-mega__cat-icon">
										<?php echo $icons->render( $cat['icon'] ?? '', $cat['icon_url'] ?? '', 'abmm-icon abmm-icon--lg', $cat ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
									</span>
									<span class="abmm-mega__cat-text">
										<span class="abmm-mega__cat-title"><?php echo esc_html( $cat['title'] ); ?></span>
										<?php if ( ! empty( $cat['description'] ) ) : ?>
											<span class="abmm-mega__cat-desc"><?php echo esc_html( $cat['description'] ); ?></span>
										<?php endif; ?>
									</span>
									<span class="abmm-mega__cat-chevron" aria-hidden="true">
										<svg width="14" height="14" viewBox="0 0 12 12"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
									</span>
								</button>

								<div
									class="abmm-mega__panel<?php echo $active ? ' is-active' : ''; ?>"
									id="<?php echo esc_attr( $cat_uid ); ?>-panel"
									role="group"
									aria-labelledby="<?php echo esc_attr( $cat_uid ); ?>-trigger"
									data-abmm-panel="<?php echo esc_attr( $cat_id ); ?>"
									<?php echo $active ? '' : 'hidden'; ?>
								>
									<?php
									// Phone layout: every category is a heading followed by its links in one
									// scroll view. With several categories the heading is an accordion button.
									$section_body_ids = $cat_uid . '-links' . ( ! empty( $cat['panel_title'] ) ? ' ' . $cat_uid . '-more' : '' );
									?>
									<div class="abmm-mega__section-title">
										<?php if ( $collapsible ) : ?>
											<button type="button" class="abmm-mega__section-toggle" aria-expanded="true" aria-controls="<?php echo esc_attr( $section_body_ids ); ?>" data-abmm-section-toggle>
										<?php endif; ?>
										<span class="abmm-mega__section-icon" aria-hidden="true"><?php echo $icons->render( $cat['icon'] ?? '', $cat['icon_url'] ?? '', 'abmm-icon abmm-icon--sm', $cat ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
										<span class="abmm-mega__section-label"><?php echo esc_html( $cat['title'] ); ?></span>
										<?php if ( $collapsible ) : ?>
												<svg class="abmm-mega__section-chevron" width="16" height="16" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
											</button>
										<?php endif; ?>
									</div>

									<?php echo $this->render_category_columns( $cat, $cat_uid . '-links' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>

									<?php if ( ! empty( $cat['panel_title'] ) ) : ?>
										<?php // The "see all" link closes the panel as a footer strip, after the links it summarises. ?>
										<p class="abmm-mega__panel-title" id="<?php echo esc_attr( $cat_uid . '-more' ); ?>">
											<?php if ( ! empty( $cat['panel_url'] ) ) : ?>
												<a <?php echo $this->link_attrs( array_merge( $cat['panel_link'] ?? $cat, array( 'url' => $cat['panel_url'] ) ), '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> href="<?php echo esc_url( $cat['panel_url'] ); ?>"><?php echo esc_html( $cat['panel_title'] ); ?></a>
											<?php else : ?>
												<?php echo esc_html( $cat['panel_title'] ); ?>
											<?php endif; ?>
										</p>
									<?php endif; ?>
								</div>
							</section>
						<?php endforeach; ?>
						<?php echo $featured; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					</div>
				<?php endif; ?>
			</div>
		</div>
		<?php
		return ob_get_clean();
	}

	/**
	 * Render the optional featured card of a mega item.
	 *
	 * Desktop shows it as a column on the right of the panel; phones show it as
	 * a compact card at the end of the item's screen.
	 *
	 * @param array $item Mega item.
	 * @return string Empty when the card is off or has no title.
	 */
	private function render_featured_card( $item ) {
		$card = is_array( $item['featured'] ?? null ) ? $item['featured'] : array();
		$title = trim( (string) ( $card['title'] ?? '' ) );
		if ( empty( $card['show'] ) || '' === $title ) {
			return '';
		}

		$text  = trim( (string) ( $card['text'] ?? '' ) );
		$url   = trim( (string) ( $card['url'] ?? '' ) );
		$image = trim( (string) ( $card['image_url'] ?? '' ) );
		$label = trim( (string) ( $card['label'] ?? '' ) );
		$has_link = '' !== $url && '#' !== $url;
		if ( $has_link && '' === $label ) {
			$label = __( 'Learn more', 'ashbi-mega-menu' );
		}

		$html = '';
		if ( '' !== $image ) {
			// Decorative: the title next to it carries the meaning.
			$html .= '<span class="abmm-mega__featured-media"><img src="' . esc_url( $image ) . '" alt="" loading="lazy" decoding="async" /></span>';
		}
		$html .= '<span class="abmm-mega__featured-body">';
		$html .= '<span class="abmm-mega__featured-title">' . esc_html( $title ) . '</span>';
		if ( '' !== $text ) {
			$html .= '<span class="abmm-mega__featured-text">' . esc_html( $text ) . '</span>';
		}
		if ( $has_link ) {
			$html .= '<span class="abmm-mega__featured-link">' . esc_html( $label ) . '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 8h9.5M8.5 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
		}
		$html .= '</span>';

		if ( $has_link ) {
			return '<a ' . $this->link_attrs( array( 'url' => $url ), 'abmm-mega__featured' ) . ' href="' . esc_url( $url ) . '">' . $html . '</a>';
		}
		return '<div class="abmm-mega__featured">' . $html . '</div>';
	}

	/**
	 * Normalize category groups (columns), including legacy flat links.
	 *
	 * @param array $cat Category data.
	 * @return array
	 */
	private function category_groups( $cat ) {
		if ( ! empty( $cat['groups'] ) && is_array( $cat['groups'] ) ) {
			return $cat['groups'];
		}

		if ( ! empty( $cat['links'] ) && is_array( $cat['links'] ) ) {
			return array(
				array(
					'id'    => 'legacy',
					'title' => '',
					'links' => $cat['links'],
				),
			);
		}

		return array();
	}

	/**
	 * Render column groups inside a category panel.
	 *
	 * @param array  $cat Category data.
	 * @param string $id  Optional element ID for the columns wrapper.
	 * @return string
	 */
	private function render_category_columns( $cat, $id = '' ) {
		$groups = $this->category_groups( $cat );
		if ( empty( $groups ) ) {
			return '';
		}

		$count = count( $groups );
		ob_start();
		?>
		<div class="abmm-mega__columns"<?php echo '' !== $id ? ' id="' . esc_attr( $id ) . '"' : ''; ?> style="--abmm-col-count: <?php echo (int) $count; ?>">
			<?php foreach ( $groups as $group ) : ?>
				<?php $col_title_id = ! empty( $group['title'] ) ? ( function_exists( 'wp_unique_id' ) ? wp_unique_id( 'abmm-col-title-' ) : uniqid( 'abmm-col-title-' ) ) : ''; ?>
				<div class="abmm-mega__col">
					<?php if ( ! empty( $group['title'] ) ) : ?>
						<div class="abmm-mega__col-title" id="<?php echo esc_attr( $col_title_id ); ?>">
							<?php if ( ! empty( $group['url'] ) ) : ?>
								<a <?php echo $this->link_attrs( $group, '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> href="<?php echo esc_url( $group['url'] ); ?>"><?php echo esc_html( $group['title'] ); ?></a>
							<?php else : ?>
								<?php echo esc_html( $group['title'] ); ?>
							<?php endif; ?>
						</div>
					<?php endif; ?>
					<ul class="abmm-mega__col-list"<?php echo $col_title_id ? ' aria-labelledby="' . esc_attr( $col_title_id ) . '"' : ''; ?>>
						<?php foreach ( ( $group['links'] ?? array() ) as $link ) : ?>
							<?php echo $this->render_col_link( $link ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<?php endforeach; ?>
					</ul>
				</div>
			<?php endforeach; ?>
		</div>
		<?php
		return ob_get_clean();
	}

	/**
	 * Render one column list link.
	 *
	 * @param array $link Link data.
	 * @return string
	 */
	private function render_col_link( $link ) {
		$icons     = ABMM_Icons::instance();
		$has_icon  = ! empty( $link['icon'] ) || ! empty( $link['icon_url'] );
		$has_url   = ! empty( $link['url'] );
		ob_start();
		?>
		<li class="abmm-mega__col-item"<?php echo $this->preview_link_attr( $link ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
			<?php if ( $has_url ) : ?>
				<a <?php echo $this->link_attrs( $link, 'abmm-mega__col-link' . ( $has_icon ? ' has-icon' : '' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> href="<?php echo esc_url( $link['url'] ); ?>">
			<?php else : ?>
				<span class="abmm-mega__col-link is-disabled<?php echo $has_icon ? ' has-icon' : ''; ?>" role="link" aria-disabled="true">
			<?php endif; ?>
				<?php if ( $has_icon ) : ?>
					<span class="abmm-mega__col-icon">
						<?php echo $icons->render( $link['icon'] ?? '', $link['icon_url'] ?? '', 'abmm-icon abmm-icon--sm', $link ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					</span>
				<?php endif; ?>
				<span class="abmm-mega__col-copy">
					<span class="abmm-mega__col-label"><?php echo esc_html( $link['label'] ); ?></span>
					<?php if ( ! empty( $link['description'] ) ) : ?>
						<span class="abmm-mega__col-description"><?php echo esc_html( $link['description'] ); ?></span>
					<?php endif; ?>
				</span>
			<?php echo $has_url ? '</a>' : '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		</li>
		<?php
		return ob_get_clean();
	}

	/**
	 * Features mega: simple multi-column icon + label grid (no sidebar).
	 *
	 * @param array $item     Mega item.
	 * @param array $settings Settings.
	 * @param string $uid      Unique item prefix.
	 * @return string
	 */
	private function render_features_panel( $item, $settings, $uid ) {
		$links         = $item['links'] ?? array();
		$cols          = min( 4, max( 1, (int) ( $item['columns'] ?? $settings['grid_columns'] ?? 3 ) ) );
		$compact_class = 1 === $cols ? ' abmm-mega--compact' : '';
		$featured      = $this->render_featured_card( $item );
		if ( '' !== $featured ) {
			$compact_class .= ' abmm-mega--has-featured';
		}

		ob_start();
		?>
		<div class="abmm-mega abmm-mega--features<?php echo esc_attr( $compact_class ); ?>" id="<?php echo esc_attr( $uid ); ?>-panel" hidden data-abmm-mega-panel data-abmm-style="features">
			<div class="abmm-mega__inner abmm-mega__inner--features">
				<ul class="abmm-mega__grid abmm-mega__grid--features" style="--abmm-grid-cols: <?php echo (int) $cols; ?>">
					<?php foreach ( $links as $link ) : ?>
						<?php echo $this->render_grid_link( $link ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<?php endforeach; ?>
				</ul>
				<?php echo $featured; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</div>
		</div>
		<?php
		return ob_get_clean();
	}

	/**
	 * Preview-only link ID attribute, empty on the live site.
	 *
	 * @param array $link Link data.
	 * @return string Escaped attribute with a leading space, or ''.
	 */
	private function preview_link_attr( $link ) {
		if ( ! $this->preview_mode || empty( $link['id'] ) ) {
			return '';
		}
		return ' data-abmm-link-id="' . esc_attr( (string) $link['id'] ) . '"';
	}

	/**
	 * Render one grid link row.
	 *
	 * @param array $link Link data.
	 * @return string
	 */
	private function render_grid_link( $link ) {
		$icons   = ABMM_Icons::instance();
		$has_url = ! empty( $link['url'] );
		ob_start();
		?>
		<li class="abmm-mega__grid-item"<?php echo $this->preview_link_attr( $link ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
			<?php if ( $has_url ) : ?>
				<a <?php echo $this->link_attrs( $link, 'abmm-mega__grid-link' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> href="<?php echo esc_url( $link['url'] ); ?>">
			<?php else : ?>
				<span class="abmm-mega__grid-link is-disabled" role="link" aria-disabled="true">
			<?php endif; ?>
				<span class="abmm-mega__grid-icon">
					<?php echo $icons->render( $link['icon'] ?? '', $link['icon_url'] ?? '', 'abmm-icon abmm-icon--sm', $link ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				</span>
				<?php if ( ! empty( $link['description'] ) ) : ?>
					<span class="abmm-mega__grid-copy">
						<span class="abmm-mega__grid-label"><?php echo esc_html( $link['label'] ); ?></span>
						<span class="abmm-mega__grid-description"><?php echo esc_html( $link['description'] ); ?></span>
					</span>
				<?php else : ?>
					<span class="abmm-mega__grid-label"><?php echo esc_html( $link['label'] ); ?></span>
				<?php endif; ?>
			<?php echo $has_url ? '</a>' : '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		</li>
		<?php
		return ob_get_clean();
	}
}
